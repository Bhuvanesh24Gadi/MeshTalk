"""Client-Server Load Balancer with Round-Robin, Least-Connections, and Consistent Hashing."""

from __future__ import annotations

import hashlib
from typing import Dict, List, Optional

from .chat_node import ChatServerNode


class LoadBalancer:
    """Routes incoming client connections to healthy regional Chat Server Nodes."""

    ALGORITHMS = ("round_robin", "least_connections", "consistent_hash")

    def __init__(self, nodes: Dict[str, ChatServerNode], algorithm: str = "round_robin") -> None:
        self.nodes = nodes
        self.algorithm = algorithm if algorithm in self.ALGORITHMS else "round_robin"
        self._rr_index = 0

    def set_algorithm(self, algorithm: str) -> str:
        if algorithm in self.ALGORITHMS:
            self.algorithm = algorithm
        return self.algorithm

    def healthy_nodes(self) -> List[ChatServerNode]:
        return [n for n in self.nodes.values() if n.is_healthy]

    def select_node(self, client_key: str = "", preferred_node: Optional[str] = None) -> Optional[ChatServerNode]:
        if preferred_node and preferred_node in self.nodes and self.nodes[preferred_node].is_healthy:
            return self.nodes[preferred_node]

        candidates = self.healthy_nodes()
        if not candidates:
            return None

        if self.algorithm == "least_connections":
            return min(candidates, key=lambda n: (len(n.clients), n.base_latency_ms))

        if self.algorithm == "consistent_hash":
            digest = int(hashlib.sha256(client_key.encode("utf-8")).hexdigest(), 16)
            return candidates[digest % len(candidates)]

        # Default: Round Robin
        node = candidates[self._rr_index % len(candidates)]
        self._rr_index = (self._rr_index + 1) % max(1, len(candidates))
        return node
