# Copyright (C) 2026-2026 Huawei Technologies Co., Ltd
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
# http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""Public biomedical MCP tools backed by provider-operated APIs.

These tools intentionally stop at structured records and artifact candidates.
All policy, permissions, cache, audit, normalization checks, and file-byte
downloads remain in the Node governance broker.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asyncio
import html
import hashlib
import json
import os
import re
import ssl
import time
import xml.etree.ElementTree as ET
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote

import certifi
import httpx
from mcp.server.fastmcp import FastMCP

from http_errors import (
    UnreachableProvider,
    attach_tool_failure_envelopes,
    describe_transport_failure,
    raise_for_status as _raise_for_status,
)
from external_urls import external_url, format_external_url

SERVER = FastMCP("sd-literature")
TIMEOUT = 12


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _log_arxiv_http(
    *,
    started_at: str,
    elapsed_ms: int,
    params: dict[str, Any] | None,
    response: httpx.Response | None,
    error_type: str | None,
) -> None:
    """Optional per-attempt diagnostics; never persist the raw research query."""
    path = os.environ.get("SCIENCE_AGENT_ARXIV_HTTP_LOG")
    if not path:
        return
    query = str((params or {}).get("search_query", ""))
    headers = response.headers if response is not None else {}
    event = {
        "at": started_at,
        "elapsed_ms": elapsed_ms,
        "pid": os.getpid(),
        "query_sha256": hashlib.sha256(query.encode()).hexdigest(),
        "status": response.status_code if response is not None else None,
        "error_type": error_type,
        "retry_after": headers.get("retry-after"),
        "date": headers.get("date"),
        "server": headers.get("server"),
        "via": headers.get("via"),
        "x_cache": headers.get("x-cache"),
        "cf_ray": headers.get("cf-ray"),
    }
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        try:
            os.write(
                descriptor, (json.dumps(event, separators=(",", ":")) + "\n").encode()
            )
        finally:
            os.close(descriptor)
    except OSError:
        # Diagnostics must never change the result of a provider call.
        pass


async def _get_json(
    url: str,
    *,
    params: dict[str, Any] | None = None,
    client: httpx.AsyncClient | None = None,
    fixed_endpoint: bool = False,
) -> Any:
    if client is None:
        async with httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False) as owned:
            return await _get_json(
                url, params=params, client=owned, fixed_endpoint=fixed_endpoint
            )
    try:
        response = await client.get(
            url, params=params, headers={"accept": "application/json"}
        )
    except httpx.TransportError as error:
        raise describe_transport_failure(
            error, method="GET", url=url, timeout=TIMEOUT
        ) from error
    _raise_for_status(response, fixed_endpoint=fixed_endpoint)
    return response.json()


async def _get_text(
    url: str,
    *,
    params: dict[str, Any] | None = None,
    accept: str = "text/plain",
    ssl_context: ssl.SSLContext | None = None,
    arxiv_diagnostics: bool = False,
    fixed_endpoint: bool = False,
) -> str:
    client_options = {"verify": ssl_context} if ssl_context is not None else {}
    async with httpx.AsyncClient(
        timeout=TIMEOUT, follow_redirects=False, **client_options
    ) as client:
        started_at = _now()
        started = time.monotonic()
        response: httpx.Response | None = None
        error_type: str | None = None
        try:
            try:
                response = await client.get(
                    url, params=params, headers={"accept": accept}
                )
            except httpx.TransportError as error:
                raise describe_transport_failure(
                    error, method="GET", url=url, timeout=TIMEOUT
                ) from error
            _raise_for_status(response, fixed_endpoint=fixed_endpoint)
            return response.text
        except Exception as error:
            # Keep the provider-side class in the arXiv diagnostic even when the
            # failure was decorated for the wire.
            error_type = type(error.__cause__ or error).__name__
            raise
        finally:
            if arxiv_diagnostics:
                _log_arxiv_http(
                    started_at=started_at,
                    elapsed_ms=round((time.monotonic() - started) * 1000),
                    params=params,
                    response=response,
                    error_type=error_type,
                )


async def _post_json(url: str, payload: Any) -> Any:
    async with httpx.AsyncClient(timeout=60, follow_redirects=False) as client:
        try:
            response = await client.post(
                url, json=payload, headers={"accept": "application/json"}
            )
        except httpx.TransportError as error:
            raise describe_transport_failure(
                error, method="POST", url=url, timeout=60
            ) from error
        _raise_for_status(response)
        return response.json()


def _citation(
    source: str, identifier: str, title: str, url: str, role: str = "database-record"
) -> dict[str, Any]:
    label = source if source in {"PDB", "GEO"} else source[0].upper() + source[1:]
    return {
        "identifier": identifier,
        "identifierType": f"{source} identifier",
        "label": f"{label} {identifier}: {title}",
        "markdown": f"[{label}:{identifier}]({url})",
        "role": role,
        "source": source.lower(),
        "url": url,
    }


def _record(
    source: str,
    identifier: str,
    title: str,
    url: str,
    data: Any,
    *,
    abstract: str | None = None,
    authors: list[str] | None = None,
    role: str = "database-record",
    scope: str = "structured-record",
    peer_review_status: str | None = None,
    warnings: list[str] | None = None,
    year: str | None = None,
) -> dict[str, Any]:
    citation = _citation(source, identifier, title, url, role)
    return {
        **({"abstract": abstract} if abstract else {}),
        "authors": authors or [],
        "citations": [citation],
        "contentScope": scope,
        "crossReferences": [],
        "fullTextRetrieved": False,
        "identifier": identifier,
        "identifierType": citation["identifierType"],
        **({"peerReviewStatus": peer_review_status} if peer_review_status else {}),
        "primaryCitation": citation,
        "source": source.lower(),
        "structuredData": data,
        "title": title,
        "url": url,
        "warnings": warnings or [],
        **({"year": year} if year else {}),
    }


def _result(
    source: str,
    tool: str,
    records: list[dict[str, Any]],
    *,
    artifacts: list[dict[str, Any]] | None = None,
    data: Any | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    return {
        **({"artifacts": artifacts} if artifacts is not None else {}),
        "attribution": source,
        **({"data": data} if data is not None else {}),
        "license": "Provider terms apply",
        "records": records,
        "retrievedAt": _now(),
        "sourceId": source.lower(),
        "toolId": tool,
        "untrusted": True,
        "warnings": warnings or [],
    }


# arXiv / PubMed / Europe PMC


def _clean(value: Any, limit: int = 4_000) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


async def _arxiv_feed(params: dict[str, Any]) -> ET.Element:
    # arXiv's edge rejects cold requests from the default httpx TLS handshake
    # with HTTP 406. Advertising post-handshake auth restores the origin path;
    # it does not disable certificate verification or present a client cert.
    ssl_context = ssl.create_default_context()
    # A bare default context trusts whatever OpenSSL loaded from the platform
    # store, and on Windows installs that store can leave arXiv's chain without
    # a usable issuer ("unable to get local issuer certificate", #1679) even
    # though httpx's own default certifi verification reaches arXiv from the
    # same process. Add certifi's roots on top of the platform trust; passing
    # cafile to create_default_context() would replace the OS/SSL_CERT_FILE
    # roots instead of extending them.
    ssl_context.load_verify_locations(cafile=certifi.where())
    ssl_context.post_handshake_auth = True
    payload = await _get_text(
        external_url("data_sources.arxiv.api_query"),
        params=params,
        accept="application/atom+xml",
        ssl_context=ssl_context,
        arxiv_diagnostics=True,
    )
    return ET.fromstring(payload)


def _arxiv_records(root: ET.Element) -> list[dict[str, Any]]:
    atom = {"atom": "http://www.w3.org/2005/Atom"}
    records: list[dict[str, Any]] = []
    for entry in root.findall("atom:entry", atom):
        raw_id = _clean(entry.findtext("atom:id", default="", namespaces=atom), 200)
        article_prefix = format_external_url(
            "data_sources.arxiv.article_template", identifier=""
        )
        identifier = raw_id.removeprefix(article_prefix).removeprefix(
            article_prefix.replace("https://", "http://", 1)
        )
        if not re.fullmatch(
            r"(?:\d{4}\.\d{4,5}|[A-Za-z.-]+/\d{7})(?:v\d+)?", identifier
        ):
            continue
        title = (
            _clean(entry.findtext("atom:title", default="", namespaces=atom), 1_000)
            or f"arXiv {identifier}"
        )
        abstract = _clean(
            entry.findtext("atom:summary", default="", namespaces=atom), 20_000
        )
        authors = [
            _clean(author.findtext("atom:name", default="", namespaces=atom), 200)
            for author in entry.findall("atom:author", atom)
        ]
        published = _clean(
            entry.findtext("atom:published", default="", namespaces=atom), 40
        )
        records.append(
            _record(
                "arxiv",
                identifier,
                title,
                format_external_url(
                    "data_sources.arxiv.article_template", identifier=identifier
                ),
                {
                    "published": published,
                    "updated": _clean(
                        entry.findtext("atom:updated", default="", namespaces=atom), 40
                    ),
                },
                abstract=abstract or None,
                authors=[author for author in authors if author],
                role="preprint",
                scope="abstract" if abstract else "metadata",
                peer_review_status="preprint",
                year=published[:4] if re.match(r"\d{4}", published) else None,
            )
        )
    return records


def _arxiv_total(root: ET.Element, returned: int) -> int:
    namespace = {"opensearch": "http://a9.com/-/spec/opensearch/1.1/"}
    raw = _clean(
        root.findtext("opensearch:totalResults", default="", namespaces=namespace), 32
    )
    return int(raw) if raw.isdigit() else returned


_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _date_window(
    from_date: str | None, to_date: str | None
) -> tuple[str | None, str | None] | None:
    """Validate an optional retrieval window, or None when neither end is given.

    A systematic review declares its cutoff before it searches, and filtering the
    <=25 records a relevance-ordered provider happens to return is not that
    window — so the constraint has to reach the provider. Both ends are ISO dates
    and either may be omitted, which covers a cutoff (`to_date` only) and an
    interval (#1892).
    """
    start = (from_date or "").strip() or None
    end = (to_date or "").strip() or None
    for value in (start, end):
        if value is None:
            continue
        # A shape check alone would accept 2020-13-01; the provider would then
        # quietly return nothing, which reads like "no such literature".
        try:
            if not _ISO_DATE.fullmatch(value):
                raise ValueError
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError:
            raise ValueError(
                "from_date and to_date must be ISO dates (YYYY-MM-DD)"
            ) from None
    if start is not None and end is not None and start > end:
        raise ValueError("from_date must not be after to_date")
    return (start, end) if start is not None or end is not None else None


async def _arxiv_search(
    query: str,
    limit: int,
    offset: int = 0,
    from_date: str | None = None,
    to_date: str | None = None,
) -> dict[str, Any]:
    normalized_query = query if ":" in query else f"all:{query}"
    window = _date_window(from_date, to_date)
    if window is not None:
        start, end = window
        # arXiv spells its window as one bracketed range inside the query.
        submitted = (start or "0001-01-01").replace("-", "") + "0000"
        until = (end or "9999-12-31").replace("-", "") + "2359"
        normalized_query = (
            f"({normalized_query}) AND submittedDate:[{submitted} TO {until}]"
        )
    bounded_limit = max(1, min(limit, 25))
    bounded_offset = max(0, min(offset, 10_000))
    root = await _arxiv_feed(
        {
            "max_results": bounded_limit,
            "search_query": normalized_query,
            "sortBy": "relevance",
            "sortOrder": "descending",
            "start": bounded_offset,
        }
    )
    records = _arxiv_records(root)
    total = _arxiv_total(root, len(records))
    returned = len(records)
    next_offset = bounded_offset + returned
    has_more = returned > 0 and next_offset < total
    return _result(
        "arxiv",
        "search",
        records,
        data={
            "hasMore": has_more,
            "nextOffset": next_offset if has_more else None,
            "offset": bounded_offset,
            "query": query,
            "returned": returned,
            "sortBy": "relevance",
            "sortOrder": "descending",
            "total": total,
        },
        warnings=[
            "arXiv records are preprints or e-prints; preserve the submitted version."
        ],
    )


async def _arxiv_get_paper(identifier: str) -> dict[str, Any]:
    normalized = identifier.strip()
    if not re.fullmatch(r"(?:\d{4}\.\d{4,5}|[A-Za-z.-]+/\d{7})(?:v\d+)?", normalized):
        raise ValueError("Invalid arXiv identifier")
    root = await _arxiv_feed({"id_list": normalized, "max_results": 1})
    records = _arxiv_records(root)
    if not records:
        raise ValueError(f"arXiv record {normalized} was not found")
    return _result(
        "arxiv",
        "get_paper",
        records[:1],
        data={"requestedIdentifier": normalized, "returned": 1},
        warnings=[
            "arXiv records are preprints or e-prints; preserve the submitted version."
        ],
    )


async def _pubmed_search(
    query: str, limit: int, from_date: str | None = None, to_date: str | None = None
) -> dict[str, Any]:
    window = _date_window(from_date, to_date)
    search_params: dict[str, Any] = {
        "db": "pubmed",
        "retmax": max(1, min(limit, 25)),
        "retmode": "json",
        "term": query,
    }
    if window is not None:
        # E-utilities filters by publication date with its own parameters and a
        # YYYY/MM/DD spelling.
        start, end = window
        # E-utilities translates a publication-date range only when both bounds are
        # present: a lone `maxdate` (or a lone `mindate`) is dropped from the query
        # translation and the provider returns the unfiltered set, which reads as
        # "no such literature". Fill the open end, as arXiv and Europe PMC already
        # do, so a bare cutoff still reaches the provider (#1892 review).
        search_params["mindate"] = (start or "1800-01-01").replace("-", "/")
        search_params["maxdate"] = (end or "2100-12-31").replace("-", "/")
        search_params["datetype"] = "pdat"
    search = await _get_json(
        external_url("data_sources.ncbi.eutils_esearch"),
        params=search_params,
    )
    ids = [
        value
        for value in search.get("esearchresult", {}).get("idlist", [])
        if re.fullmatch(r"\d{1,9}", str(value))
    ][:limit]
    if not ids:
        return _result("pubmed", "search", [])
    summaries = await _get_json(
        external_url("data_sources.ncbi.eutils_esummary"),
        params={"db": "pubmed", "id": ",".join(ids), "retmode": "json"},
    )
    result = summaries.get("result", {})
    records: list[dict[str, Any]] = []
    for pmid in ids:
        item = result.get(pmid, {})
        title = _clean(item.get("title"), 1_000) or f"PubMed {pmid}"
        authors = [
            _clean(author.get("name"), 200)
            for author in item.get("authors", [])
            if isinstance(author, dict)
        ]
        pubdate = _clean(item.get("pubdate"), 40)
        records.append(
            _record(
                "pubmed",
                pmid,
                title,
                format_external_url(
                    "data_sources.ncbi.pubmed_article_template", pmid=pmid
                ),
                item,
                authors=[author for author in authors if author],
                role="primary-literature",
                scope="metadata",
                year=(
                    re.search(r"\d{4}", pubdate).group(0)
                    if re.search(r"\d{4}", pubdate)
                    else None
                ),
            )
        )
    return _result("pubmed", "search", records)


async def _europe_pmc_search(
    query: str, limit: int, from_date: str | None = None, to_date: str | None = None
) -> dict[str, Any]:
    window = _date_window(from_date, to_date)
    if window is not None:
        # Europe PMC takes the window inside the query itself.
        start, end = window
        query = f"({query}) AND (FIRST_PDATE:[{start or '1800-01-01'} TO {end or '2100-12-31'}])"
    payload = await _get_json(
        external_url("data_sources.europe_pmc.search_api"),
        params={
            "format": "json",
            "pageSize": max(1, min(limit, 25)),
            "query": query,
            "resultType": "core",
        },
    )
    records: list[dict[str, Any]] = []
    for item in payload.get("resultList", {}).get("result", []):
        pmcid = _clean(item.get("pmcid"), 32).upper()
        source_id = _clean(item.get("id"), 80)
        source = _clean(item.get("source"), 20).upper()
        identifier = pmcid if re.fullmatch(r"PMC\d{1,12}", pmcid) else source_id
        if not identifier:
            continue
        title = _clean(item.get("title"), 1_000) or f"Europe PMC {identifier}"
        abstract = _clean(item.get("abstractText"), 20_000)
        url = (
            format_external_url(
                "data_sources.europe_pmc.pmc_article_template", identifier=pmcid
            )
            if pmcid
            else format_external_url(
                "data_sources.europe_pmc.article_template",
                source=source or "MED",
                identifier=source_id,
            )
        )
        records.append(
            _record(
                "europe-pmc",
                identifier,
                title,
                url,
                item,
                abstract=abstract or None,
                authors=[
                    name.strip()
                    for name in _clean(item.get("authorString"), 4_000).split(",")
                    if name.strip()
                ],
                role="primary-literature",
                scope="abstract" if abstract else "metadata",
                year=_clean(item.get("firstPublicationDate"), 40)[:4] or None,
            )
        )
    return _result("europe-pmc", "search", records)


# ScienceDiscovery WorkSwarm adapter. Only scholarly bibliographic search is exported.
import unicodedata
from typing import Literal


async def crossref(query: str, limit: int):
    result = await _get_json(
        "https://api.crossref.org/works",
        params={
            "query.bibliographic": query,
            "rows": limit,
            "select": "DOI,title,author,published,URL",
        },
    )
    return crossref_records(result["message"]["items"])


def crossref_records(items):
    rows = []
    for item in items:
        doi = item.get("DOI", "")
        if not doi:
            continue
        authors = [
            _clean(f"{a.get('given', '')} {a.get('family', '')}", 100)
            for a in item.get("author", [])[:12]
        ]
        date = item.get("published", {}).get("date-parts", [[]])[0]
        rows.append(
            _record(
                "crossref",
                doi,
                _clean((item.get("title") or [doi])[0], 300),
                "https://doi.org/" + quote(doi, safe="/"),
                {},
                authors=authors,
                scope="metadata",
                year=str(date[0]) if date else None,
            )
        )
    return _result("crossref", "search", rows)


def _openalex_excerpt(index):
    """Only reconstruct contiguous text, never fill gaps or trust large offsets."""
    if not isinstance(index, dict) or not index or len(index) > 5000:
        return
    words = {}
    for word, positions in index.items():
        if (not isinstance(word, str) or not word.strip() or len(word) > 1000
                or not isinstance(positions, list) or not positions):
            return
        for pos in positions:
            if type(pos) is not int or not 0 <= pos < 5000 or pos in words:
                return
            words[pos] = word
    if len(words) == max(words) + 1:
        return _clean(" ".join(words[i] for i in range(len(words))), 1000)


async def openalex(query, limit):
    result = await _get_json(
        "https://api.openalex.org/works", params={"search": query, "per_page": limit}
    )
    rows = []
    for item in result["results"]:
        doi = (item.get("doi") or "").removeprefix("https://doi.org/")
        ref = item.get("id", "")
        if not re.fullmatch(r"https://openalex.org/W\d+", ref):
            continue
        authors = [
            a["author"]["display_name"]
            for a in item.get("authorships", [])[:8]
            if a.get("author", {}).get("display_name")
        ]
        excerpt = _openalex_excerpt(item.get("abstract_inverted_index"))
        rows.append(
            _record(
                "openalex",
                doi or ref.split("/")[-1],
                _clean(item.get("title"), 300),
                ref,
                {},
                authors=authors,
                abstract=excerpt,
                scope="abstract" if excerpt else "metadata",
                year=str(item.get("publication_year") or ""),
            )
        )
    return _result("openalex", "search", rows)


def validate(query, limit):
    query = unicodedata.normalize("NFC", query.strip())
    if (
        not 1 <= len(query) <= 250
        or not 1 <= limit <= 10
        or re.search(r"sk-[\w-]{18,}|[\r\n\x00]", query)
    ):
        raise ValueError("Provide 1 to 250 public characters and limit from 1 to 10")
    return query


def compact(result):
    for row in result["records"]:
        raw = row.pop("structuredData", None)
        if isinstance(raw, dict):
            doi = raw.get("doi") or next(
                (
                    i.get("value")
                    for i in raw.get("articleids", [])
                    if i.get("idtype") == "doi"
                ),
                None,
            )
            if doi:
                row["doi"] = str(doi)[:180]
        if row["source"] in ("crossref", "openalex") and re.fullmatch(
            r"10\.\d{4,9}/[^\s?#]+", row["identifier"]
        ):
            row["doi"] = row["identifier"]
        if "abstract" in row:
            row["abstract"] = row["abstract"][:1000]
        row["authors"] = row["authors"][:8]
    return result


PROVIDERS = {
    "crossref": crossref,
    "arxiv": _arxiv_search,
    "pubmed": _pubmed_search,
    "europepmc": _europe_pmc_search,
    "openalex": openalex,
}


@SERVER.tool()
async def search_all(query: str, limit: int = 5) -> dict[str, Any]:
    """Search five public literature indexes concurrently. Deduplicate by DOI and title. Report incomplete sources."""
    query = validate(query, limit)

    async def get(provider):
        async with asyncio.timeout(13):
            return compact(await provider(query, limit))["records"]

    results = await asyncio.gather(
        *(get(p) for p in PROVIDERS.values()), return_exceptions=True
    )
    failed = [
        name for name, x in zip(PROVIDERS, results) if isinstance(x, BaseException)
    ]
    if len(failed) == len(results):
        raise ValueError("All literature providers unavailable")
    rows = []
    titles = set()
    ids = set()
    for i in range(limit):
        for result in results:
            if not isinstance(result, list) or i >= len(result):
                continue
            row = result[i]
            title = re.sub(r"[^\w]+", "", row["title"].casefold())
            doi = (
                str(row.get("doi") or row["identifier"])
                .casefold()
                .removeprefix("https://doi.org/")
            )
            if not doi.startswith("10."):
                doi = row["source"] + ":" + doi
            if (title and title in titles) or doi in ids:
                continue
            titles.add(title)
            ids.add(doi)
            rows.append(row)
    return _result(
        "all",
        "search_all",
        rows[:limit],
        data=dict(
            failed=failed,
            counts={
                name: len(x)
                for name, x in zip(PROVIDERS, results)
                if isinstance(x, list)
            },
        ),
        warnings=["Unavailable: " + name for name in failed],
    )


@SERVER.tool()
async def doi_lookup(identifier: str) -> dict[str, Any]:
    """Look up one exact DOI via Crossref."""
    doi = validate(identifier, 1).removeprefix("https://doi.org/")
    if not re.fullmatch(r"10\.\d{4,9}/[^\s?#]+", doi):
        raise ValueError("Invalid DOI")
    payload = await _get_json("https://api.crossref.org/works/" + quote(doi, safe="/"))
    if payload["message"].get("DOI", "").casefold() != doi.casefold():
        raise ValueError("DOI mismatch")
    return compact(crossref_records([payload["message"]]))


@SERVER.tool()
async def arxiv_get_paper(identifier: str) -> dict[str, Any]:
    """Get arXiv preprint metadata by exact arXiv ID."""
    return compact(await _arxiv_get_paper(validate(identifier, 1)))


@SERVER.tool()
async def search(
    query: str,
    source: Literal[
        "all", "crossref", "arxiv", "pubmed", "europepmc", "openalex", "doi", "arxivid"
    ] = "all",
    limit: int = 5,
) -> dict[str, Any]:
    """Search public scholarly metadata. Use doi or arxivid for identifier lookup. No full text."""
    query = validate(query, limit)
    if source == "all":
        return await search_all(query, limit)
    if source == "doi":
        return await doi_lookup(query)
    if source == "arxivid":
        return await arxiv_get_paper(query)
    try:
        return compact(await PROVIDERS[source](query, limit))
    except Exception as exc:
        raise ValueError(f"{source} unavailable ({type(exc).__name__})") from None


@SERVER.tool()
async def arxiv_search(query: str, limit: int = 5) -> dict[str, Any]:
    """Find preprints in arXiv."""
    return await search(query, "arxiv", limit)


@SERVER.tool()
async def pubmed_search(query: str, limit: int = 5) -> dict[str, Any]:
    """Search PubMed for article metadata."""
    return await search(query, "pubmed", limit)


@SERVER.tool()
async def europe_pmc_search(query: str, limit: int = 5) -> dict[str, Any]:
    """Search Europe PMC for article metadata and abstracts."""
    return await search(query, "europepmc", limit)


@SERVER.tool()
async def crossref_search(query: str, limit: int = 5) -> dict[str, Any]:
    """Search Crossref DOI metadata."""
    return await search(query, "crossref", limit)


@SERVER.tool()
async def openalex_search(query: str, limit: int = 5) -> dict[str, Any]:
    """Search OpenAlex scholarly metadata."""
    return await search(query, "openalex", limit)


if __name__ == "__main__":
    SERVER.run(transport="stdio")
