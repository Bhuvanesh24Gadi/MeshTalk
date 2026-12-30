"""Represents an independent regional Chat Server Node in the distributed cluster."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any, Dict, Set


@dataclass
class ConnectedClient:
    client_id: str
    username: str
    status: str = "online"
    color: str = "#2563eb"
    room_id: str = "general"
    node_id: str = ""
    connected_at: float = field(default_factory=time.time)
    writer: Any = None  # asyncio.StreamWriter for live WS clients


class ChatServerNode:
    """Handles client WebSocket sessions, heartbeats, and Broker Pub/Sub fan-out."""

    def __init__(self, node_id: str, region: str, base_latency_ms: int) -> None:
        self.node_id = node_id
        self.region = region
        self.base_latency_ms = base_latency_ms
        self.status: str = "online"  # online | offline | partitioned
        self.clients: Dict[str, ConnectedClient] = {}
        self.messages_handled: int = 0
        self.last_heartbeat: float = time.time()
        self.cpu_load: float = 12.0

    @property
    def is_healthy(self) -> bool:
        return self.status == "online"

    def attach_client(self, client: ConnectedClient) -> None:
        client.node_id = self.node_id
        self.clients[client.client_id] = client
        self._recalc_load()

    def detach_client(self, client_id: str) -> None:
        self.clients.pop(client_id, None)
        self._recalc_load()

    def _recalc_load(self) -> None:
        self.cpu_load = min(98.0, round(10.0 + len(self.clients) * 7.5 + (self.messages_handled % 18) * 0.6, 1))

    async def deliver_to_local_clients(self, frame_bytes: bytes) -> int:
        """Push a WebSocket frame to all live clients attached to this server node."""
        if self.status == "offline":
            return 0
        delivered = 0
        dead_ids: Set[str] = set()
        for cid, client in list(self.clients.items()):
            if client.writer is None:
                delivered += 1
                continue
            try:
                client.writer.write(frame_bytes)
                await client.writer.drain()
                delivered += 1
            except Exception:
                dead_ids.add(cid)
        for cid in dead_ids:
            self.detach_client(cid)
        return delivered

    def heartbeat(self) -> None:
        if self.status != "offline":
            self.last_heartbeat = time.time()
            self._recalc_load()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.node_id,
            "region": self.region,
            "status": self.status,
            "base_latency_ms": self.base_latency_ms,
            "active_clients": len(self.clients),
            "messages_handled": self.messages_handled,
            "cpu_load": self.cpu_load,
            "last_heartbeat": self.last_heartbeat,
        }
