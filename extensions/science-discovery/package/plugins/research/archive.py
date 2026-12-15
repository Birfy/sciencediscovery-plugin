# Adapted from ScienceDiscovery 44ce408, Apache-2.0. Imports scoped to this extension.
from __future__ import annotations
import random
import re,math,threading
from dataclasses import dataclass,field
from typing import Any,Dict,List,Optional,Tuple
from .selection import Candidate,SelectionContext
from typing import Callable
OnEvent=Callable
SCORE_KEY="score"
ARCHIVE_UPDATED="archive-updated"
NO_VALID_CANDIDATES="no-valid-candidates"
@dataclass
class Program:
    """One executable candidate, its lineage and its measured metrics."""

    program_id: str
    iteration: int
    island: int
    parent_id: "str | None"
    code: str
    change_summary: str
    metrics: Dict[str, Any]
    valid: bool
    error: str = ""

def _code_tokens(source: str) -> "set[str]":
    return set(re.findall(r"[一-鿿]|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?", source.lower()))

def code_distance(left: str, right: str) -> float:
    """Token-Jaccard distance between two programs.

    Used by ``OpenEvolveArchive`` to bin candidates by diversity. Returns 0 for
    identical token sets and 1 for disjoint sets, matching upstream's
    insertion-time binning.
    """
    a, b = _code_tokens(left), _code_tokens(right)
    return 1.0 - len(a & b) / len(a | b) if a or b else 0.0
def _noop(_kind: str, _payload: Dict[str, Any]) -> None:
    return None

@dataclass
class OpenEvolveArchive:
    """Thread-safe MAP-Elites and island state shared by proposers and merger."""

    archive_size: int = 20
    num_islands: int = 3
    feature_bins: int = 4
    exploitation_ratio: float = 0.7
    migration_interval: int = 4
    max_code_length: int = 20_000
    rng_seed: int = 0
    candidate_limit: Optional[int] = None
    programs: Dict[str, Program] = field(default_factory=dict)
    history: List[Program] = field(default_factory=list)
    island_cells: List[Dict[Tuple[int, int], str]] = field(default_factory=list)
    island_generations: List[int] = field(default_factory=list)
    best_id: Optional[str] = None
    baseline_id: Optional[str] = None
    migrations: int = 0
    _next_iteration: int = 1
    _last_migration_generation: int = 0
    on_event: OnEvent = field(default=_noop, repr=False)
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)
    _rng: "random.Random" = field(init=False, repr=False)

    def __post_init__(self) -> None:
        import random

        self._rng = random.Random(self.rng_seed)
        self.island_cells = [dict() for _ in range(self.num_islands)]
        self.island_generations = [0 for _ in range(self.num_islands)]

    def _fitness(self, program: Program) -> float:
        return float(program.metrics.get(SCORE_KEY) or 0.0)

    def _archive_ids_locked(self) -> List[str]:
        ids = {pid for cells in self.island_cells for pid in cells.values()}
        ranked = sorted(ids, key=lambda pid: self._fitness(self.programs[pid]), reverse=True)
        return ranked[: self.archive_size]

    def _feature_cell_locked(self, code: str) -> Tuple[int, int]:
        length_ratio = math.log1p(len(code)) / math.log1p(self.max_code_length)
        complexity = min(self.feature_bins - 1, int(length_ratio * self.feature_bins))
        references = [program.code for program in self.programs.values() if program.valid]
        diversity = (
            sum(code_distance(code, other) for other in references) / len(references)
            if references
            else 0.0
        )
        diversity_bin = min(self.feature_bins - 1, int(diversity * self.feature_bins))
        return complexity, diversity_bin

    def add_program(self, program: Program, *, baseline: bool = False) -> bool:
        with self._lock:
            if program.program_id in self.programs:
                return False
            self.programs[program.program_id] = program
            self.history.append(program)
            if baseline:
                self.baseline_id = program.program_id
            if not program.valid:
                return False

            island = program.island % self.num_islands
            cell = self._feature_cell_locked(program.code)
            incumbent_id = self.island_cells[island].get(cell)
            changed = incumbent_id is None or self._fitness(program) > self._fitness(
                self.programs[incumbent_id]
            )
            if changed:
                self.island_cells[island][cell] = program.program_id
                self.on_event("inserted", {
                    "node_index": program.iteration,
                    "complexity_bin": cell[0],
                    "diversity_bin": cell[1],
                    "island": island,
                    "via": "insert",
                })
            self.island_generations[island] += 1

            if self.best_id is None or self._fitness(program) > self._fitness(
                self.programs[self.best_id]
            ):
                self.best_id = program.program_id

            if (
                max(self.island_generations) - self._last_migration_generation
                >= self.migration_interval
            ):
                self._migrate_locked()
            return changed

    def _migrate_locked(self) -> None:
        outgoing: List[Tuple[int, Tuple[int, int], str]] = []
        for island, cells in enumerate(self.island_cells):
            if not cells:
                continue
            elite_id = max(cells.values(), key=lambda pid: self._fitness(self.programs[pid]))
            target = (island + 1) % self.num_islands
            cell = self._feature_cell_locked(self.programs[elite_id].code)
            outgoing.append((target, cell, elite_id))
        for target, cell, elite_id in outgoing:
            incumbent_id = self.island_cells[target].get(cell)
            if incumbent_id is None or self._fitness(self.programs[elite_id]) > self._fitness(
                self.programs[incumbent_id]
            ):
                self.island_cells[target][cell] = elite_id
                self.migrations += 1
                elite_program = self.programs[elite_id]
                source_island = next(
                    (i for i, cells in enumerate(self.island_cells)
                     if elite_id in cells.values() and i != target),
                    target,
                )
                self.on_event("migrated", {
                    "node_index": elite_program.iteration,
                    "from_island": source_island,
                    "to_island": target,
                })
                self.on_event("inserted", {
                    "node_index": elite_program.iteration,
                    "complexity_bin": cell[0],
                    "diversity_bin": cell[1],
                    "island": target,
                    "via": "migration",
                })
        self._last_migration_generation = max(self.island_generations)

    def select_parent(self) -> Optional[Tuple[int, int, Program, Program, Program]]:
        with self._lock:
            if self.best_id is None:
                raise RuntimeError("OpenEvolve archive has not been seeded")
            iteration = self._next_iteration
            if self.candidate_limit is not None and iteration > self.candidate_limit:
                return None
            self._next_iteration += 1
            island = (iteration - 1) % self.num_islands
            island_ids = list(dict.fromkeys(self.island_cells[island].values()))
            archive_ids = self._archive_ids_locked()
            pool_ids = island_ids or archive_ids
            if not pool_ids:
                raise RuntimeError("OpenEvolve archive has no parent candidates")
            

            if not hasattr(self, "_selection") or self._selection is None:
                self._selection = EpsilonGreedy(self._rng, self.exploitation_ratio)
            rows = [
                Candidate(artifact_id="openevolve", version=i,
                          score=self._fitness(self.programs[pid]))
                for i, pid in enumerate(pool_ids)
            ]
            sel_ctx = SelectionContext(head=rows[0], candidates=tuple(rows), n_workers=1)
            parent_id = pool_ids[self._selection.select(sel_ctx, 1)[0].version]
            parent = self.programs[parent_id]
            best = self.programs[self.best_id]
            inspiration_id = max(
                archive_ids,
                key=lambda pid: code_distance(parent.code, self.programs[pid].code),
            )
            return iteration, island, parent, best, self.programs[inspiration_id]

    def best(self) -> Program:
        with self._lock:
            if self.best_id is None:
                raise RuntimeError("OpenEvolve archive has no best program")
            return self.programs[self.best_id]

    def baseline(self) -> Program:
        with self._lock:
            if self.baseline_id is None:
                raise RuntimeError("OpenEvolve archive has no baseline program")
            return self.programs[self.baseline_id]

    def summary(self) -> Dict[str, Any]:
        with self._lock:
            archive_ids = self._archive_ids_locked()
            return {
                "programs_evaluated": len(self.history),
                "valid_programs": sum(program.valid for program in self.history),
                "archive_ids": archive_ids,
                "island_cell_counts": [len(cells) for cells in self.island_cells],
                "island_generations": list(self.island_generations),
                "migrations": self.migrations,
            }

def _program_summary(program: Program) -> Dict[str, Any]:
    return {
        "program_id": program.program_id,
        "iteration": program.iteration,
        "island": program.island,
        "parent_id": program.parent_id,
        "change_summary": program.change_summary,
        "metrics": program.metrics,
        "valid": program.valid,
        "error": program.error,
        "code_chars": len(program.code),
    }

class EpsilonGreedy:
    """OpenEvolve's in-pool parent rule at the standard selection seam."""

    def __init__(self, rng, exploitation_ratio: float) -> None:
        self.rng = rng
        self.exploitation_ratio = exploitation_ratio

    def select(self, ctx, n: int):
        candidates = list(ctx.candidates)
        if not candidates:
            return [ctx.head] * n
        if self.rng.random() < self.exploitation_ratio:
            pick = max(candidates, key=lambda c: c.score or 0.0)
        else:
            pick = self.rng.choice(candidates)
        return [pick] * n
