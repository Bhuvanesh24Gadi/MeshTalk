"""Distributed Pub/Sub Message Broker coordinating cross-node message fan-out and failover."""

from __future__ import annotations

import asyncio
import random
import time
from typing import Any, Dict, List, Optional

from .chat_node import ChatServerNode, ConnectedClient
from .load_balancer import LoadBalancer
from .protocol import ChatMessage, LamportClock, encode_ws_json
from .storage import DistributedStore


class DistributedClusterBroker:
    """Orchestrates 3 Chat Server Nodes, Load Balancer, Pub/Sub fan-out, and Replicated Storage."""

    def __init__(self, db_path: str = "data/meshtalk.db") -> None:
        self.store = DistributedStore(db_path=db_path)
        self.clock = LamportClock(initial=self.store.get_max_lamport())

        self.nodes: Dict[str, ChatServerNode] = {
            "node-us-east": ChatServerNode("node-us-east", "US-East (Virginia)", 18),
            "node-eu-west": ChatServerNode("node-eu-west", "EU-West (Frankfurt)", 34),
            "node-ap-south": ChatServerNode("node-ap-south", "AP-South (Bengaluru)", 12),
        }
        self.load_balancer = LoadBalancer(self.nodes, algorithm="round_robin")

        # Network chaos / simulation settings
        self.injected_latency_ms: int = 0
        self.packet_loss_pct: int = 0
        self.partitioned: bool = False
        self.total_messages_routed: int = len(self.store.get_messages())
        self.total_retries: int = 0
        self.started_at: float = time.time()

        # Seed virtual online peers across nodes so cluster looks alive immediately
        self._seed_virtual_peers()
        self.log("INFO", "Broker", "Distributed cluster initialized with 3 regional nodes & SQLite replication.")

    def _seed_virtual_peers(self) -> None:
        peers = [
            ("peer_aanya", "Aanya Sharma", "online", "#2563eb", "node-us-east"),
            ("peer_rohan", "Rohan Verma", "online", "#059669", "node-eu-west"),
            ("peer_priya", "Priya Nair", "away", "#7c3aed", "node-ap-south"),
        ]
        for cid, name, status, color, nid in peers:
            client = ConnectedClient(client_id=cid, username=name, status=status, color=color, node_id=nid)
            self.nodes[nid].attach_client(client)

    def log(self, level: str, source: str, message: str) -> Dict[str, Any]:
        return self.store.add_log(level, source, message)

    async def broadcast_event(self, payload: Dict[str, Any], origin_node_id: Optional[str] = None) -> int:
        frame = encode_ws_json(payload)
        delivered = 0
        for nid, node in self.nodes.items():
            if node.status == "offline":
                continue
            # If network partition is active, node-ap-south is isolated from US/EU nodes
            if self.partitioned and origin_node_id:
                origin_isolated = origin_node_id == "node-ap-south"
                target_isolated = nid == "node-ap-south"
                if origin_isolated != target_isolated:
                    continue
            delivered += await node.deliver_to_local_clients(frame)
        return delivered

    async def publish_message(
        self,
        room_id: str,
        sender: str,
        sender_color: str,
        content: str,
        origin_node_id: Optional[str] = None,
        msg_type: str = "text",
        reply_to: Optional[Dict[str, str]] = None,
        attachment: Optional[Dict[str, Any]] = None,
        client_lamport: int = 0,
    ) -> Dict[str, Any]:
        node = self.load_balancer.select_node(client_key=sender, preferred_node=origin_node_id)
        if node is None:
            raise RuntimeError("All server nodes are offline! Bring at least one node online to route messages.")

        # Simulate injected latency if enabled
        if self.injected_latency_ms > 0:
            await asyncio.sleep(min(self.injected_latency_ms, 800) / 1000.0)

        # Simulate packet loss + At-Least-Once automatic retry
        retried = False
        if self.packet_loss_pct > 0 and random.randint(1, 100) <= self.packet_loss_pct:
            retried = True
            self.total_retries += 1
            self.log("WARN", node.node_id, f"Packet dropped under {self.packet_loss_pct}% loss; At-Least-Once retry succeeded.")

        lamport = self.clock.update(client_lamport) if client_lamport > 0 else self.clock.tick()
        healthy_count = len(self.load_balancer.healthy_nodes())
        hop_extra = self.injected_latency_ms

        trace = [
            {"hop": "Client SDK", "detail": f"WebSocket frame from {sender}", "ms": 3 + (hop_extra // 4)},
            {"hop": "Load Balancer", "detail": f"{self.load_balancer.algorithm} -> {node.node_id}", "ms": 4 + (hop_extra // 4)},
            {"hop": node.node_id, "detail": f"Validated & stamped Lamport L={lamport}" + (" (Retried)" if retried else ""), "ms": node.base_latency_ms // 2},
            {"hop": "Pub/Sub Broker", "detail": f"Fan-out to {healthy_count} healthy node(s)" + (" [PARTITIONED]" if self.partitioned else ""), "ms": 7 + (hop_extra // 2)},
            {"hop": "Replicated DB", "detail": f"Quorum write persisted ({room_id})", "ms": 5},
        ]

        msg = ChatMessage.create(
            room_id=room_id,
            sender=sender,
            sender_color=sender_color,
            content=content,
            lamport=lamport,
            origin_node=node.node_id,
            msg_type=msg_type,
            reply_to=reply_to,
            attachment=attachment,
            trace=trace,
        )
        msg_dict = msg.to_dict()
        self.store.save_message(msg_dict)
        node.messages_handled += 1
        node.heartbeat()
        self.total_messages_routed += 1

        self.log("INFO", node.node_id, f"Routed message {msg.id} in {room_id} (L={lamport}) via Broker.")
        await self.broadcast_event({"type": "chat_message", "message": msg_dict}, origin_node_id=node.node_id)
        await self.broadcast_event({"type": "cluster_state", "cluster": self.get_cluster_state()})
        return msg_dict

    async def toggle_node(self, node_id: str) -> Dict[str, Any]:
        if node_id not in self.nodes:
            raise KeyError(f"Unknown node: {node_id}")
        node = self.nodes[node_id]

        if node.status == "online":
            node.status = "offline"
            # Failover all connected clients from this node to remaining healthy nodes
            displaced = list(node.clients.values())
            node.clients.clear()
            migrated = 0
            for client in displaced:
                target = self.load_balancer.select_node(client_key=client.username)
                if target:
                    target.attach_client(client)
                    migrated += 1
                    if client.writer is not None:
                        try:
                            client.writer.write(encode_ws_json({"type": "node_assigned", "node_id": target.node_id, "reason": f"Failover from {node_id}"}))
                            await client.writer.drain()
                        except Exception:
                            pass
            self.log("ERROR", node_id, f"Node went OFFLINE. Automatic failover migrated {migrated} client(s) to healthy nodes.")
        else:
            node.status = "online"
            node.heartbeat()
            self.log("INFO", node_id, f"Node recovered ONLINE and rejoined Pub/Sub replication mesh.")

        state = self.get_cluster_state()
        await self.broadcast_event({"type": "cluster_state", "cluster": state})
        return state

    async def toggle_partition(self) -> Dict[str, Any]:
        self.partitioned = not self.partitioned
        if self.partitioned:
            self.nodes["node-ap-south"].status = "partitioned" if self.nodes["node-ap-south"].status == "online" else self.nodes["node-ap-south"].status
            self.log("WARN", "Network", "Network partition injected: node-ap-south isolated from US-East & EU-West (AP mode).")
        else:
            if self.nodes["node-ap-south"].status == "partitioned":
                self.nodes["node-ap-south"].status = "online"
            self.log("INFO", "Network", "Network partition healed. Lamport clocks & replication logs reconciled.")
        state = self.get_cluster_state()
        await self.broadcast_event({"type": "cluster_state", "cluster": state})
        return state

    async def run_stress_test(self, count: int = 12, room_id: str = "incidents") -> Dict[str, Any]:
        sent = 0
        for i in range(1, count + 1):
            try:
                await self.publish_message(
                    room_id=room_id,
                    sender=f"LoadBot-{(i % 3) + 1}",
                    sender_color="#d97706",
                    content=f"[Stress Burst #{i}/{count}] Synthetic distributed payload routed under {self.load_balancer.algorithm}.",
                    msg_type="text",
                )
                sent += 1
            except RuntimeError:
                break
        return {"sent": sent, "cluster": self.get_cluster_state()}

    def get_online_users(self) -> List[Dict[str, Any]]:
        users = []
        for node in self.nodes.values():
            for c in node.clients.values():
                users.append({
                    "client_id": c.client_id,
                    "username": c.username,
                    "status": c.status,
                    "color": c.color,
                    "node_id": node.node_id,
                })
        return users

    def get_cluster_state(self) -> Dict[str, Any]:
        healthy = [n for n in self.nodes.values() if n.is_healthy]
        avg_latency = (
            round(sum(n.base_latency_ms for n in healthy) / len(healthy) + self.injected_latency_ms, 1)
            if healthy
            else 0
        )
        return {
            "algorithm": self.load_balancer.algorithm,
            "lamport_clock": self.clock.value,
            "injected_latency_ms": self.injected_latency_ms,
            "packet_loss_pct": self.packet_loss_pct,
            "partitioned": self.partitioned,
            "total_messages_routed": self.total_messages_routed,
            "total_retries": self.total_retries,
            "avg_latency_ms": avg_latency,
            "uptime_sec": int(time.time() - self.started_at),
            "nodes": [n.to_dict() for n in self.nodes.values()],
            "online_users": self.get_online_users(),
            "logs": self.store.get_logs(limit=60),
        }
