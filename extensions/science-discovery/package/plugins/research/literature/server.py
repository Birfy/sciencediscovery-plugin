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

"""Compact scholarly search using the same providers as the host-managed sources MCP."""

from __future__ import annotations

import asyncio
from pathlib import Path
import re
import sys
from typing import Any, Literal
import unicodedata
from urllib.parse import quote

from mcp.server.fastmcp import FastMCP

if __package__:
    from . import public_biomed_mcp as providers
    from .identifiers import doi_matches, exact_doi
else:
    # WorkSwarm starts this file with python -I and no package search path.
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from research.literature import public_biomed_mcp as providers
    from research.literature.identifiers import doi_matches, exact_doi


SERVER = FastMCP("sd-literature")
_clean = providers._clean
_record = providers._record
_result = providers._result


async def crossref(query: str, limit: int):
    result = await providers._get_json(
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
    result = await providers._get_json(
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
    "arxiv": providers._arxiv_search,
    "pubmed": providers._pubmed_search,
    "europepmc": providers._europe_pmc_search,
    "openalex": openalex,
}


@SERVER.tool()
async def search_all(query: str, limit: int = 5) -> dict[str, Any]:
    """Search five public literature indexes concurrently. Deduplicate by DOI and title. Report incomplete sources."""
    query = validate(query, limit)

    async def get(provider):
        async with asyncio.timeout(13):
            if provider is crossref and exact_doi(query):
                return (await doi_lookup(query))["records"]
            return doi_matches(compact(await provider(query, limit))["records"], query)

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
    doi = exact_doi(validate(identifier, 1))
    if not doi:
        raise ValueError("Invalid DOI")
    async with asyncio.timeout(13):
        payload = await providers._get_json("https://api.crossref.org/works/" + quote(doi, safe="/"))
    if payload["message"].get("DOI", "").casefold() != doi.casefold():
        raise ValueError("DOI mismatch")
    return compact(crossref_records([payload["message"]]))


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
    if source == "doi" or (source == "crossref" and exact_doi(query)):
        return await doi_lookup(query)
    if source == "arxivid":
        async with asyncio.timeout(13):
            return compact(await providers._arxiv_get_paper(query))
    try:
        async with asyncio.timeout(13):
            result = compact(await PROVIDERS[source](query, limit))
            if exact_doi(query):
                return _result(source, "search", doi_matches(result["records"], query))
            return result
    except Exception as exc:
        raise ValueError(f"{source} unavailable ({type(exc).__name__})") from None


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
