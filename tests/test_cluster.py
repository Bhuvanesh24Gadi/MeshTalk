"""Unit & Integration tests for MeshTalk Distributed Client-Server Chat Cluster."""

import asyncio
import tempfile
import unittest
from pathlib import Path

from backend.broker import DistributedClusterBroker
from backend.protocol import LamportClock, compute_ws_accept_key, encode_ws_frame


class TestDistributedCluster(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = str(Path(self.tmpdir.name) / "test.db")
        self.broker = DistributedClusterBroker(db_path=self.db_path)

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_lamport_clock_monotonic(self) -> None:
        clk = LamportClock(initial=5)
        self.assertEqual(clk.tick(), 6)
        self.assertEqual(clk.update(10), 11)
        self.assertEqual(clk.update(3), 12)

    def test_ws_accept_key_rfc6455(self) -> None:
        # Official RFC 6455 example key
        self.assertEqual(
            compute_ws_accept_key("dGhlIHNhbXBsZSBub25jZQ=="),
            "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=",
        )
        frame = encode_ws_frame(b"hello")
        self.assertEqual(frame[0], 0x81)
        self.assertEqual(frame[1], 5)

    def test_load_balancer_algorithms(self) -> None:
        lb = self.broker.load_balancer
        lb.set_algorithm("round_robin")
        picks = [lb.select_node("alice").node_id for _ in range(3)]
        self.assertEqual(len(set(picks)), 3)

        lb.set_algorithm("consistent_hash")
        n1 = lb.select_node("bhuvanesh").node_id
        n2 = lb.select_node("bhuvanesh").node_id
        self.assertEqual(n1, n2)

        lb.set_algorithm("least_connections")
        self.assertIsNotNone(lb.select_node("bob"))

    def test_publish_and_failover(self) -> None:
        async def scenario() -> None:
            msg = await self.broker.publish_message(
                room_id="general",
                sender="Tester",
                sender_color="#2563eb",
                content="Hello distributed nodes!",
                origin_node_id="node-us-east",
            )
            self.assertEqual(msg["origin_node"], "node-us-east")
            self.assertGreater(msg["lamport"], 0)
            self.assertEqual(len(msg["trace"]), 5)

            # Take down node-us-east and verify automatic client failover
            state = await self.broker.toggle_node("node-us-east")
            us_node = next(n for n in state["nodes"] if n["id"] == "node-us-east")
            self.assertEqual(us_node["status"], "offline")
            self.assertEqual(us_node["active_clients"], 0)

            # Publishing still succeeds on remaining healthy nodes
            msg2 = await self.broker.publish_message(
                room_id="general",
                sender="Tester",
                sender_color="#2563eb",
                content="Still works during node failure!",
            )
            self.assertNotEqual(msg2["origin_node"], "node-us-east")

            # Bring node back online
            state2 = await self.broker.toggle_node("node-us-east")
            us_node2 = next(n for n in state2["nodes"] if n["id"] == "node-us-east")
            self.assertEqual(us_node2["status"], "online")

        asyncio.run(scenario())


if __name__ == "__main__":
    unittest.main()
