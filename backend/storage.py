"""SQLite persistence layer simulating a replicated distributed datastore."""

from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, List, Optional


class DistributedStore:
    """Stores rooms, messages, cluster logs, and user feedback in SQLite."""

    def __init__(self, db_path: str | Path = "data/meshtalk.db") -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()
        self._seed_defaults()

    def _init_schema(self) -> None:
        cur = self._conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS rooms (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                room_type TEXT NOT NULL DEFAULT 'channel',
                created_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                room_id TEXT NOT NULL,
                sender TEXT NOT NULL,
                sender_color TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp REAL NOT NULL,
                lamport INTEGER NOT NULL,
                origin_node TEXT NOT NULL,
                msg_type TEXT NOT NULL DEFAULT 'text',
                reply_to TEXT,
                attachment TEXT,
                reactions TEXT NOT NULL DEFAULT '{}',
                pinned INTEGER NOT NULL DEFAULT 0,
                edited INTEGER NOT NULL DEFAULT 0,
                trace TEXT NOT NULL DEFAULT '[]'
            );

            CREATE TABLE IF NOT EXISTS event_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp REAL NOT NULL,
                level TEXT NOT NULL,
                source TEXT NOT NULL,
                message TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at REAL NOT NULL
            );
            """
        )
        self._conn.commit()

    def _seed_defaults(self) -> None:
        cur = self._conn.cursor()
        count = cur.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]
        if count > 0:
            return

        now = time.time()
        default_rooms = [
            ("general", "#general", "Primary cluster-wide engineering lobby", "channel", now - 3600),
            ("distributed-systems", "#distributed-systems", "Consensus, replication, and client-server chat design", "channel", now - 3500),
            ("architecture", "#architecture", "Load balancers, WebSocket gateways, and Pub/Sub brokers", "channel", now - 3400),
            ("incidents", "#incidents", "Live failover drills, latency alerts, and chaos engineering", "channel", now - 3300),
            ("dm-aanya", "@Aanya Sharma", "Direct message channel with Systems Architect", "dm", now - 3200),
            ("dm-rohan", "@Rohan Verma", "Direct message channel with SRE Lead", "dm", now - 3100),
        ]
        cur.executemany(
            "INSERT OR IGNORE INTO rooms (id, name, description, room_type, created_at) VALUES (?, ?, ?, ?, ?)",
            default_rooms,
        )

        seed_messages = [
            (
                "msg_seed_001",
                "general",
                "Aanya Sharma",
                "#2563eb",
                "Welcome to MeshTalk! Every message here routes through our Load Balancer -> Chat Node -> Pub/Sub Broker -> Replicated Store.",
                now - 900,
                1,
                "node-us-east",
                "text",
                None,
                None,
                json.dumps({"🚀": ["Rohan Verma", "Priya Nair"]}),
                1,
                0,
                json.dumps([
                    {"hop": "Client SDK", "detail": "WebSocket frame sent", "ms": 3},
                    {"hop": "Load Balancer", "detail": "Round-Robin -> node-us-east", "ms": 4},
                    {"hop": "node-us-east", "detail": "Stamped Lamport L=1", "ms": 5},
                    {"hop": "Pub/Sub Broker", "detail": "Fan-out to 3 healthy nodes", "ms": 8},
                    {"hop": "Replicated DB", "detail": "Quorum write ACK (2/3)", "ms": 6},
                ]),
            ),
            (
                "msg_seed_002",
                "general",
                "Rohan Verma",
                "#059669",
                "Try opening the Cluster Monitor tab and taking down a server node — clients automatically fail over to healthy nodes without losing chat history.",
                now - 600,
                2,
                "node-eu-west",
                "text",
                None,
                None,
                json.dumps({"👍": ["Aanya Sharma"]}),
                0,
                0,
                json.dumps([
                    {"hop": "Client SDK", "detail": "WebSocket frame sent", "ms": 4},
                    {"hop": "Load Balancer", "detail": "Consistent Hash -> node-eu-west", "ms": 3},
                    {"hop": "node-eu-west", "detail": "Stamped Lamport L=2", "ms": 6},
                    {"hop": "Pub/Sub Broker", "detail": "Fan-out to 3 healthy nodes", "ms": 7},
                    {"hop": "Replicated DB", "detail": "Quorum write ACK (2/3)", "ms": 5},
                ]),
            ),
            (
                "msg_seed_003",
                "distributed-systems",
                "Priya Nair",
                "#7c3aed",
                "Remember: Lamport clocks guarantee causal ordering (a -> b implies L(a) < L(b)), even when physical clocks drift across regional server nodes.",
                now - 450,
                3,
                "node-ap-south",
                "text",
                None,
                None,
                json.dumps({"🔥": ["Aanya Sharma"]}),
                1,
                0,
                json.dumps([
                    {"hop": "Client SDK", "detail": "WebSocket frame sent", "ms": 3},
                    {"hop": "Load Balancer", "detail": "Least-Conn -> node-ap-south", "ms": 4},
                    {"hop": "node-ap-south", "detail": "Stamped Lamport L=3", "ms": 5},
                    {"hop": "Pub/Sub Broker", "detail": "Fan-out to 3 healthy nodes", "ms": 9},
                    {"hop": "Replicated DB", "detail": "Quorum write ACK (2/3)", "ms": 6},
                ]),
            ),
            (
                "msg_seed_004",
                "architecture",
                "Aanya Sharma",
                "#2563eb",
                "Client -> API Gateway (TLS/WS) -> Regional Chat Node -> Pub/Sub Message Broker -> Target Chat Nodes -> Connected Clients",
                now - 300,
                4,
                "node-us-east",
                "code",
                None,
                None,
                json.dumps({}),
                0,
                0,
                json.dumps([
                    {"hop": "Client SDK", "detail": "Code block packet sent", "ms": 4},
                    {"hop": "Load Balancer", "detail": "Round-Robin -> node-us-east", "ms": 3},
                    {"hop": "node-us-east", "detail": "Stamped Lamport L=4", "ms": 5},
                    {"hop": "Pub/Sub Broker", "detail": "Fan-out to 3 healthy nodes", "ms": 8},
                    {"hop": "Replicated DB", "detail": "Quorum write ACK (2/3)", "ms": 6},
                ]),
            ),
            (
                "msg_seed_005",
                "dm-aanya",
                "Aanya Sharma",
                "#2563eb",
                "Hey! Send a direct message here anytime to verify private room routing across server nodes.",
                now - 200,
                5,
                "node-us-east",
                "text",
                None,
                None,
                json.dumps({}),
                0,
                0,
                json.dumps([
                    {"hop": "Client SDK", "detail": "DM WebSocket frame", "ms": 3},
                    {"hop": "Load Balancer", "detail": "Sticky Session -> node-us-east", "ms": 3},
                    {"hop": "node-us-east", "detail": "Stamped Lamport L=5", "ms": 4},
                    {"hop": "Pub/Sub Broker", "detail": "Private channel fan-out", "ms": 6},
                    {"hop": "Replicated DB", "detail": "Persisted encrypted DM", "ms": 5},
                ]),
            ),
        ]
        cur.executemany(
            """
            INSERT OR IGNORE INTO messages
            (id, room_id, sender, sender_color, content, timestamp, lamport, origin_node,
             msg_type, reply_to, attachment, reactions, pinned, edited, trace)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_messages,
        )
        self._conn.commit()

    def get_rooms(self) -> List[Dict[str, Any]]:
        rows = self._conn.execute("SELECT * FROM rooms ORDER BY room_type ASC, created_at ASC").fetchall()
        return [dict(r) for r in rows]

    def create_room(self, room_id: str, name: str, description: str, room_type: str = "channel") -> Dict[str, Any]:
        now = time.time()
        self._conn.execute(
            "INSERT OR IGNORE INTO rooms (id, name, description, room_type, created_at) VALUES (?, ?, ?, ?, ?)",
            (room_id, name, description, room_type, now),
        )
        self._conn.commit()
        return {"id": room_id, "name": name, "description": description, "room_type": room_type, "created_at": now}

    def save_message(self, msg: Dict[str, Any]) -> None:
        self._conn.execute(
            """
            INSERT OR REPLACE INTO messages
            (id, room_id, sender, sender_color, content, timestamp, lamport, origin_node,
             msg_type, reply_to, attachment, reactions, pinned, edited, trace)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg["id"],
                msg["room_id"],
                msg["sender"],
                msg["sender_color"],
                msg["content"],
                msg["timestamp"],
                msg["lamport"],
                msg["origin_node"],
                msg.get("msg_type", "text"),
                json.dumps(msg["reply_to"]) if msg.get("reply_to") else None,
                json.dumps(msg["attachment"]) if msg.get("attachment") else None,
                json.dumps(msg.get("reactions", {})),
                1 if msg.get("pinned") else 0,
                1 if msg.get("edited") else 0,
                json.dumps(msg.get("trace", [])),
            ),
        )
        self._conn.commit()

    def get_messages(self, room_id: Optional[str] = None, limit: int = 200) -> List[Dict[str, Any]]:
        if room_id:
            rows = self._conn.execute(
                "SELECT * FROM messages WHERE room_id = ? ORDER BY lamport ASC, timestamp ASC LIMIT ?",
                (room_id, limit),
            ).fetchall()
        else:
            rows = self._conn.execute(
                "SELECT * FROM messages ORDER BY lamport ASC, timestamp ASC LIMIT ?",
                (limit,),
            ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["reply_to"] = json.loads(d["reply_to"]) if d["reply_to"] else None
            d["attachment"] = json.loads(d["attachment"]) if d["attachment"] else None
            d["reactions"] = json.loads(d["reactions"]) if d["reactions"] else {}
            d["pinned"] = bool(d["pinned"])
            d["edited"] = bool(d["edited"])
            d["trace"] = json.loads(d["trace"]) if d["trace"] else []
            result.append(d)
        return result

    def update_message_content(self, msg_id: str, new_content: str) -> Optional[Dict[str, Any]]:
        self._conn.execute(
            "UPDATE messages SET content = ?, edited = 1 WHERE id = ?",
            (new_content, msg_id),
        )
        self._conn.commit()
        return self.get_message_by_id(msg_id)

    def delete_message(self, msg_id: str) -> bool:
        cur = self._conn.execute("DELETE FROM messages WHERE id = ?", (msg_id,))
        self._conn.commit()
        return cur.rowcount > 0

    def toggle_pin(self, msg_id: str) -> Optional[Dict[str, Any]]:
        msg = self.get_message_by_id(msg_id)
        if not msg:
            return None
        new_pin = 0 if msg["pinned"] else 1
        self._conn.execute("UPDATE messages SET pinned = ? WHERE id = ?", (new_pin, msg_id))
        self._conn.commit()
        return self.get_message_by_id(msg_id)

    def toggle_reaction(self, msg_id: str, emoji: str, username: str) -> Optional[Dict[str, Any]]:
        msg = self.get_message_by_id(msg_id)
        if not msg:
            return None
        reactions = msg["reactions"]
        users = reactions.get(emoji, [])
        if username in users:
            users.remove(username)
            if not users:
                reactions.pop(emoji, None)
            else:
                reactions[emoji] = users
        else:
            users.append(username)
            reactions[emoji] = users
        self._conn.execute("UPDATE messages SET reactions = ? WHERE id = ?", (json.dumps(reactions), msg_id))
        self._conn.commit()
        return self.get_message_by_id(msg_id)

    def get_message_by_id(self, msg_id: str) -> Optional[Dict[str, Any]]:
        row = self._conn.execute("SELECT * FROM messages WHERE id = ?", (msg_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["reply_to"] = json.loads(d["reply_to"]) if d["reply_to"] else None
        d["attachment"] = json.loads(d["attachment"]) if d["attachment"] else None
        d["reactions"] = json.loads(d["reactions"]) if d["reactions"] else {}
        d["pinned"] = bool(d["pinned"])
        d["edited"] = bool(d["edited"])
        d["trace"] = json.loads(d["trace"]) if d["trace"] else []
        return d

    def get_max_lamport(self) -> int:
        row = self._conn.execute("SELECT MAX(lamport) FROM messages").fetchone()
        return int(row[0]) if row and row[0] is not None else 0

    def add_log(self, level: str, source: str, message: str) -> Dict[str, Any]:
        now = time.time()
        self._conn.execute(
            "INSERT INTO event_logs (timestamp, level, source, message) VALUES (?, ?, ?, ?)",
            (now, level, source, message),
        )
        self._conn.commit()
        return {"timestamp": now, "level": level, "source": source, "message": message}

    def get_logs(self, limit: int = 100) -> List[Dict[str, Any]]:
        rows = self._conn.execute(
            "SELECT timestamp, level, source, message FROM event_logs ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

    def clear_logs(self) -> None:
        self._conn.execute("DELETE FROM event_logs")
        self._conn.commit()

    def save_feedback(self, name: str, email: str, message: str) -> Dict[str, Any]:
        now = time.time()
        self._conn.execute(
            "INSERT INTO feedback (name, email, message, created_at) VALUES (?, ?, ?, ?)",
            (name, email, message, now),
        )
        self._conn.commit()
        return {"name": name, "email": email, "message": message, "created_at": now}

    def reset_demo_data(self) -> None:
        self._conn.executescript("DELETE FROM messages; DELETE FROM rooms; DELETE FROM event_logs;")
        self._conn.commit()
        self._seed_defaults()
