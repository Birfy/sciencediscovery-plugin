"""SD built-in public record connectors, grouped under one managed stdio server."""

import sys, inspect
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mcp.server.fastmcp import FastMCP
from research.literature import public_biomed_mcp, uniprot_mcp, llm_wiki_mcp
from research.literature.http_errors import attach_tool_failure_envelopes

SERVER = FastMCP("sdsources")
for module, prefix in [
    (public_biomed_mcp, ""),
    (uniprot_mcp, "uniprot_"),
    (llm_wiki_mcp, "wiki_"),
]:
    for name, f in inspect.getmembers(module, inspect.iscoroutinefunction):
        if name.startswith("_") or f.__module__ != module.__name__:
            continue
        SERVER.add_tool(f, name=prefix + name)
attach_tool_failure_envelopes(SERVER)
if __name__ == "__main__":
    SERVER.run(transport="stdio")
