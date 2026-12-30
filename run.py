#!/usr/bin/env python3
"""Launch the MeshTalk Distributed Client-Server Chat Platform (Zero External Dependencies)."""

import argparse
import asyncio
from pathlib import Path

from backend.broker import DistributedClusterBroker
from backend.server import MeshTalkGatewayServer


def main() -> None:
    parser = argparse.ArgumentParser(description="Run MeshTalk Distributed Client-Server Chat Cluster")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="HTTP + WebSocket port (default: 8080)")
    args = parser.parse_args()

    db_file = Path(__file__).resolve().parent / "data" / "meshtalk.db"
    broker = DistributedClusterBroker(db_path=str(db_file))
    server = MeshTalkGatewayServer(broker=broker, host=args.host, port=args.port)

    print("=" * 64)
    print("  MeshTalk — Distributed Client-Server Chat Platform")
    print("=" * 64)
    print(f"  Web UI & REST API : http://{args.host}:{args.port}")
    print(f"  Live WebSocket    : ws://{args.host}:{args.port}/ws")
    print("  Active Nodes      : node-us-east, node-eu-west, node-ap-south")
    print("  Storage           : SQLite Replicated Store (data/meshtalk.db)")
    print("  Press Ctrl+C to stop the cluster.")
    print("=" * 64)

    try:
        asyncio.run(server.serve_forever())
    except KeyboardInterrupt:
        print("\nShutting down MeshTalk cluster cleanly...")


if __name__ == "__main__":
    main()
