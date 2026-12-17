# Adapted from ScienceDiscovery 44ce408, Apache-2.0. Imports scoped to this extension.
"""Shared node identity and tree queries; mutations belong to each algorithm."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Generic, TypeVar


@dataclass
class Node:
    index: int
    parent_index: int | None


N = TypeVar("N", bound=Node)


class Tree(Generic[N]):
    # Subclasses own initialization and their mutation lock. Queries acquire it
    # once; callers already holding it use the node collection directly.
    nodes: list[N]

    def get_node(self, index: int) -> N:
        with self._lock:
            if index < 0 or index >= len(self.nodes):
                raise IndexError(index)
            return self.nodes[index]

    def get_children(self, index: int) -> list[N]:
        with self._lock:
            return [node for node in self.nodes if node.parent_index == index]

    def get_ancestors(self, index: int) -> list[N]:
        """Nearest parent first, excluding the node itself."""
        with self._lock:
            if index < 0 or index >= len(self.nodes):
                raise IndexError(index)
            result = []
            parent = self.nodes[index].parent_index
            while parent is not None:
                result.append(self.nodes[parent])
                parent = self.nodes[parent].parent_index
            return result

"""Research-specific mutations on the shared tree query abstraction."""
from dataclasses import dataclass
from threading import RLock




@dataclass
class ResearchNode(Node):
    data: dict


class ResearchTree(Tree[ResearchNode]):
    def __init__(self, data: list[dict]):
        self._lock = RLock()
        indices = {n['id']: i for i, n in enumerate(data)}
        self.nodes = [ResearchNode(i, indices.get(n['parentId']), n) for i, n in enumerate(data)]

    def find(self, identifier: str) -> ResearchNode:
        return next(n for n in self.nodes if n.data['id'] == identifier)
