---
name: literature-review
description: Run a single-agent literature review by sequencing literature-searcher, evidence-extractor and report-writer. Use when the user asks for a literature survey or review and no orchestrator is present.
---

# Literature Review

This skill only sequences the three copied skills. It does not replace their rules.

1. Use `literature-searcher` to retrieve sources through the literature MCP tools available in the current session. Produce deduplicated `literature_sources.json`. If no literature MCP tool is available, stop and report that gap. Do not run the bundled retrieval scripts and do not call APIs directly.
2. Use `evidence-extractor` on that `literature_sources.json`. Keep `evidence_items.json`.
3. Write one knowledge summary from `evidence_items.json` only: findings, the source citation of each finding, and gaps. Do not add claims that are not in the evidence package. This summary is the domain summary that `report-writer` expects.
4. Use `report-writer` on that summary and the verified source files. Write the report to the requested path. If `declare_artifact` is unavailable, or required graph identities are unavailable, keep the report as a plain file and record that as a host gap, not as a failed review.

Return the paths of `literature_sources.json`, `evidence_items.json` and the report, plus coverage and limitations.
