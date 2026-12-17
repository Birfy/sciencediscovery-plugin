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
