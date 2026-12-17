"""Exact scholarly identifiers shared by the MCP service and the desktop client."""

import re


def exact_doi(query):
    """Recognise one identifier only, never a DOI embedded in a topic search."""
    if not isinstance(query, str):
        return None
    match = re.fullmatch(
        r"(?:doi:[ \t]*)?(?:https?://(?:dx\.)?doi\.org/)?(10\.\d{4,9}/[^\s?#]+)",
        query.strip(), re.I,
    )
    return match[1] if match else None


def doi_matches(rows, query):
    """Drop approximate results before ranking. Missing or conflicting IDs fail closed."""
    wanted = exact_doi(query)
    if not wanted:
        return rows
    matches = []
    for row in rows:
        candidates = (exact_doi(row.get(k)) for k in ("doi", "identifier", "url"))
        found = {doi.casefold() for doi in candidates if doi}
        if found == {wanted.casefold()}:
            matches.append(row)
    return matches


def arxiv_id(value):
    if not isinstance(value, str):
        return None
    match = re.fullmatch(
        r"(?:arxiv:[ \t]*|https?://arxiv\.org/abs/)?"
        r"((?:[0-9]{4}\.[0-9]{4,5}|[a-z.-]+/[0-9]{7})(?:v[1-9][0-9]*)?)",
        value.strip(), re.I,
    )
    return match[1] if match else None


def arxiv_matches(rows, query):
    """Keep the returned revision for a base ID, require a requested revision exactly."""
    wanted = arxiv_id(query)
    if not wanted:
        return []
    matches = []
    for row in rows:
        found = arxiv_id(row.get("identifier"))
        link = arxiv_id(row.get("url"))
        if not found or not link or link.casefold() != found.casefold():
            continue
        base = re.sub(r"v[0-9]+$", "", found.casefold())
        if wanted.casefold() in (base, found.casefold()):
            matches.append(row)
    return matches
