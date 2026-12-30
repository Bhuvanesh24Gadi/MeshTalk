"""Async HTTP + RFC 6455 WebSocket Gateway Server for MeshTalk Distributed Chat."""

from __future__ import annotations

import asyncio
import json
import mimetypes
import urllib.parse
import uuid
from pathlib import Path
from typing import Any, Dict, Tuple

from .broker import DistributedClusterBroker
from .chat_node import ConnectedClient
from .protocol import compute_ws_accept_key, encode_ws_frame, encode_ws_json, read_ws_frame

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".ico": "image/x-icon",
}


class MeshTalkGatewayServer:
    """Serves static frontend assets, REST endpoints, and live WebSocket connections."""

    def __init__(self, broker: DistributedClusterBroker, host: str = "127.0.0.1", port: int = 8080) -> None:
        self.broker = broker
        self.host = host
        self.port = port
        self._server: asyncio.AbstractServer | None = None

    async def start(self) -> None:
        self._server = await asyncio.start_server(self._handle_connection, self.host, self.port)

    async def stop(self) -> None:
        if self._server:
            self._server.close()
            await self._server.wait_closed()

    async def serve_forever(self) -> None:
        await self.start()
        assert self._server is not None
        async with self._server:
            await self._server.serve_forever()

    async def _handle_connection(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            request_line_raw = await asyncio.wait_for(reader.readline(), timeout=15.0)
            if not request_line_raw:
                writer.close()
                return
            request_line = request_line_raw.decode("utf-8", errors="replace").strip()
            parts = request_line.split(" ")
            if len(parts) < 2:
                writer.close()
                return
            method, raw_path = parts[0].upper(), parts[1]

            headers: Dict[str, str] = {}
            while True:
                line = await reader.readline()
                if not line or line in (b"\r\n", b"\n"):
                    break
                decoded = line.decode("utf-8", errors="replace").strip()
                if ":" in decoded:
                    k, v = decoded.split(":", 1)
                    headers[k.strip().lower()] = v.strip()

            # Check for WebSocket upgrade
            if headers.get("upgrade", "").lower() == "websocket" and raw_path.startswith("/ws"):
                await self._handle_websocket(reader, writer, headers, raw_path)
                return

            # Read HTTP request body if present
            content_length = int(headers.get("content-length", "0") or "0")
            body = await reader.readexactly(content_length) if content_length > 0 else b""

            if method == "OPTIONS":
                await self._send_http(writer, 204, b"", "text/plain")
                return

            parsed = urllib.parse.urlparse(raw_path)
            path = parsed.path
            query = urllib.parse.parse_qs(parsed.query)

            if path.startswith("/api/"):
                await self._handle_api(writer, method, path, query, body)
            else:
                await self._serve_static(writer, path)
        except Exception:
            try:
                await self._send_json(writer, 500, {"error": "Internal server error"})
            except Exception:
                pass
        finally:
            try:
                if not writer.is_closing():
                    writer.close()
            except Exception:
                pass

    async def _handle_websocket(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        headers: Dict[str, str],
        raw_path: str,
    ) -> None:
        ws_key = headers.get("sec-websocket-key", "")
        if not ws_key:
            writer.close()
            return
        accept = compute_ws_accept_key(ws_key)
        handshake = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        )
        writer.write(handshake.encode("ascii"))
        await writer.drain()

        parsed = urllib.parse.urlparse(raw_path)
        qs = urllib.parse.parse_qs(parsed.query)
        username = (qs.get("username", ["Guest"])[0] or "Guest")[:32]
        color = qs.get("color", ["#2563eb"])[0]
        preferred = qs.get("node", [None])[0]
        if preferred == "auto":
            preferred = None

        node = self.broker.load_balancer.select_node(client_key=username, preferred_node=preferred)
        if not node:
            writer.write(encode_ws_json({"type": "error", "message": "No healthy server nodes available."}))
            await writer.drain()
            writer.close()
            return

        client = ConnectedClient(
            client_id=f"ws_{uuid.uuid4().hex[:8]}",
            username=username,
            status="online",
            color=color,
            node_id=node.node_id,
            writer=writer,
        )
        node.attach_client(client)
        self.broker.log("INFO", node.node_id, f"WebSocket client '{username}' connected via Load Balancer.")

        # Send initial bootstrap snapshot
        writer.write(
            encode_ws_json(
                {
                    "type": "welcome",
                    "client_id": client.client_id,
                    "node_id": node.node_id,
                    "cluster": self.broker.get_cluster_state(),
                    "rooms": self.broker.store.get_rooms(),
                    "messages": self.broker.store.get_messages(),
                }
            )
        )
        await writer.drain()
        await self.broker.broadcast_event({"type": "cluster_state", "cluster": self.broker.get_cluster_state()})

        try:
            while True:
                frame = await read_ws_frame(reader)
                if frame is None:
                    break
                opcode, payload = frame
                if opcode == 0x8:  # Close
                    break
                if opcode == 0x9:  # Ping -> Pong
                    writer.write(encode_ws_frame(payload, opcode=0xA))
                    await writer.drain()
                    continue
                if opcode != 0x1:
                    continue

                data = json.loads(payload.decode("utf-8"))
                ev_type = data.get("type")

                if ev_type == "send_message":
                    try:
                        await self.broker.publish_message(
                            room_id=data.get("room_id", "general"),
                            sender=data.get("sender", client.username),
                            sender_color=data.get("sender_color", client.color),
                            content=data.get("content", ""),
                            origin_node_id=data.get("preferred_node") or client.node_id,
                            msg_type=data.get("msg_type", "text"),
                            reply_to=data.get("reply_to"),
                            attachment=data.get("attachment"),
                            client_lamport=int(data.get("lamport", 0)),
                        )
                    except RuntimeError as exc:
                        writer.write(encode_ws_json({"type": "error", "message": str(exc)}))
                        await writer.drain()

                elif ev_type == "typing":
                    await self.broker.broadcast_event(
                        {
                            "type": "typing",
                            "room_id": data.get("room_id", "general"),
                            "username": data.get("username", client.username),
                            "node_id": client.node_id,
                        }
                    )

                elif ev_type == "update_profile":
                    client.username = str(data.get("username", client.username))[:32]
                    client.status = str(data.get("status", client.status))
                    client.color = str(data.get("color", client.color))
                    pref = data.get("preferred_node")
                    if pref and pref != "auto" and pref in self.broker.nodes and self.broker.nodes[pref].is_healthy:
                        old_node = self.broker.nodes.get(client.node_id)
                        if old_node:
                            old_node.detach_client(client.client_id)
                        self.broker.nodes[pref].attach_client(client)
                        writer.write(encode_ws_json({"type": "node_assigned", "node_id": pref, "reason": "User switched node"}))
                        await writer.drain()
                    await self.broker.broadcast_event({"type": "cluster_state", "cluster": self.broker.get_cluster_state()})

                elif ev_type == "ping":
                    writer.write(encode_ws_json({"type": "pong", "ts": data.get("ts")}))
                    await writer.drain()
        except Exception:
            pass
        finally:
            cur_node = self.broker.nodes.get(client.node_id)
            if cur_node:
                cur_node.detach_client(client.client_id)
            self.broker.log("INFO", client.node_id, f"WebSocket client '{client.username}' disconnected.")
            await self.broker.broadcast_event({"type": "cluster_state", "cluster": self.broker.get_cluster_state()})

    async def _handle_api(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        path: str,
        query: Dict[str, Any],
        body: bytes,
    ) -> None:
        payload: Dict[str, Any] = {}
        if body:
            try:
                payload = json.loads(body.decode("utf-8"))
            except Exception:
                await self._send_json(writer, 400, {"error": "Invalid JSON payload"})
                return

        if method == "GET" and path == "/api/status":
            await self._send_json(writer, 200, {"ok": True, "mode": "python-cluster", "cluster": self.broker.get_cluster_state()})
            return

        if method == "GET" and path == "/api/bootstrap":
            await self._send_json(
                writer,
                200,
                {
                    "cluster": self.broker.get_cluster_state(),
                    "rooms": self.broker.store.get_rooms(),
                    "messages": self.broker.store.get_messages(),
                },
            )
            return

        if method == "GET" and path == "/api/rooms":
            await self._send_json(writer, 200, {"rooms": self.broker.store.get_rooms()})
            return

        if method == "POST" and path == "/api/rooms":
            raw_name = str(payload.get("name", "")).strip()
            if not raw_name:
                await self._send_json(writer, 400, {"error": "Room name required"})
                return
            room_type = payload.get("room_type", "channel")
            prefix = "@" if room_type == "dm" else "#"
            display_name = raw_name if raw_name.startswith(prefix) else f"{prefix}{raw_name}"
            slug = raw_name.lower().lstrip("#@").replace(" ", "-")
            room_id = f"{'dm-' if room_type == 'dm' else ''}{slug}"
            room = self.broker.store.create_room(room_id, display_name, str(payload.get("description", "Custom distributed channel")), room_type)
            self.broker.log("INFO", "Broker", f"Created room {display_name} and replicated metadata across nodes.")
            await self.broker.broadcast_event({"type": "room_created", "room": room})
            await self._send_json(writer, 201, {"room": room})
            return

        if method == "GET" and path == "/api/messages":
            room_id = query.get("room_id", [None])[0]
            await self._send_json(writer, 200, {"messages": self.broker.store.get_messages(room_id=room_id)})
            return

        if method == "POST" and path == "/api/messages":
            try:
                msg = await self.broker.publish_message(
                    room_id=payload.get("room_id", "general"),
                    sender=payload.get("sender", "Guest"),
                    sender_color=payload.get("sender_color", "#2563eb"),
                    content=payload.get("content", ""),
                    origin_node_id=payload.get("origin_node") if payload.get("origin_node") != "auto" else None,
                    msg_type=payload.get("msg_type", "text"),
                    reply_to=payload.get("reply_to"),
                    attachment=payload.get("attachment"),
                    client_lamport=int(payload.get("lamport", 0)),
                )
                await self._send_json(writer, 201, {"message": msg})
            except RuntimeError as exc:
                await self._send_json(writer, 503, {"error": str(exc)})
            return

        if method == "POST" and path.startswith("/api/messages/") and path.endswith("/react"):
            msg_id = path.split("/")[3]
            updated = self.broker.store.toggle_reaction(msg_id, str(payload.get("emoji", "👍")), str(payload.get("username", "Guest")))
            if updated:
                await self.broker.broadcast_event({"type": "message_updated", "message": updated})
                await self._send_json(writer, 200, {"message": updated})
            else:
                await self._send_json(writer, 404, {"error": "Message not found"})
            return

        if method == "POST" and path.startswith("/api/messages/") and path.endswith("/pin"):
            msg_id = path.split("/")[3]
            updated = self.broker.store.toggle_pin(msg_id)
            if updated:
                await self.broker.broadcast_event({"type": "message_updated", "message": updated})
                await self._send_json(writer, 200, {"message": updated})
            else:
                await self._send_json(writer, 404, {"error": "Message not found"})
            return

        if method == "PUT" and path.startswith("/api/messages/"):
            msg_id = path.split("/")[3]
            updated = self.broker.store.update_message_content(msg_id, str(payload.get("content", "")))
            if updated:
                await self.broker.broadcast_event({"type": "message_updated", "message": updated})
                await self._send_json(writer, 200, {"message": updated})
            else:
                await self._send_json(writer, 404, {"error": "Message not found"})
            return

        if method == "DELETE" and path.startswith("/api/messages/"):
            msg_id = path.split("/")[3]
            ok = self.broker.store.delete_message(msg_id)
            if ok:
                await self.broker.broadcast_event({"type": "message_deleted", "id": msg_id})
                await self._send_json(writer, 200, {"deleted": True, "id": msg_id})
            else:
                await self._send_json(writer, 404, {"error": "Message not found"})
            return

        if method == "POST" and path.startswith("/api/nodes/") and path.endswith("/toggle"):
            node_id = path.split("/")[3]
            try:
                state = await self.broker.toggle_node(node_id)
                await self._send_json(writer, 200, {"cluster": state})
            except KeyError as exc:
                await self._send_json(writer, 404, {"error": str(exc)})
            return

        if method == "POST" and path == "/api/cluster/algorithm":
            algo = self.broker.load_balancer.set_algorithm(str(payload.get("algorithm", "round_robin")))
            self.broker.log("INFO", "LoadBalancer", f"Switched routing policy to '{algo}'.")
            state = self.broker.get_cluster_state()
            await self.broker.broadcast_event({"type": "cluster_state", "cluster": state})
            await self._send_json(writer, 200, {"cluster": state})
            return

        if method == "POST" and path == "/api/cluster/chaos":
            if "injected_latency_ms" in payload:
                self.broker.injected_latency_ms = max(0, min(1000, int(payload["injected_latency_ms"])))
            if "packet_loss_pct" in payload:
                self.broker.packet_loss_pct = max(0, min(40, int(payload["packet_loss_pct"])))
            self.broker.log(
                "WARN",
                "ChaosEngine",
                f"Updated network conditions: +{self.broker.injected_latency_ms}ms latency, {self.broker.packet_loss_pct}% packet loss.",
            )
            state = self.broker.get_cluster_state()
            await self.broker.broadcast_event({"type": "cluster_state", "cluster": state})
            await self._send_json(writer, 200, {"cluster": state})
            return

        if method == "POST" and path == "/api/cluster/partition":
            state = await self.broker.toggle_partition()
            await self._send_json(writer, 200, {"cluster": state})
            return

        if method == "POST" and path == "/api/cluster/stress-test":
            count = max(1, min(30, int(payload.get("count", 12))))
            room_id = str(payload.get("room_id", "incidents"))
            res = await self.broker.run_stress_test(count=count, room_id=room_id)
            await self._send_json(writer, 200, res)
            return

        if method == "POST" and path == "/api/logs/clear":
            self.broker.store.clear_logs()
            state = self.broker.get_cluster_state()
            await self.broker.broadcast_event({"type": "cluster_state", "cluster": state})
            await self._send_json(writer, 200, {"cluster": state})
            return

        if method == "POST" and path == "/api/feedback":
            fb = self.broker.store.save_feedback(
                str(payload.get("name", "Anonymous")),
                str(payload.get("email", "")),
                str(payload.get("message", "")),
            )
            await self._send_json(writer, 201, {"saved": True, "feedback": fb})
            return

        if method == "POST" and path == "/api/reset":
            self.broker.store.reset_demo_data()
            for n in self.broker.nodes.values():
                n.status = "online"
            self.broker.partitioned = False
            self.broker.injected_latency_ms = 0
            self.broker.packet_loss_pct = 0
            self.broker.log("INFO", "Broker", "Cluster and demo database reset to clean defaults.")
            await self._send_json(
                writer,
                200,
                {
                    "cluster": self.broker.get_cluster_state(),
                    "rooms": self.broker.store.get_rooms(),
                    "messages": self.broker.store.get_messages(),
                },
            )
            return

        await self._send_json(writer, 404, {"error": f"Unknown API endpoint: {path}"})

    async def _serve_static(self, writer: asyncio.StreamWriter, path: str) -> None:
        if path == "/" or path == "":
            path = "/index.html"
        rel = path.lstrip("/")
        file_path = (FRONTEND_DIR / rel).resolve()
        try:
            file_path.relative_to(FRONTEND_DIR.resolve())
        except ValueError:
            await self._send_http(writer, 403, b"Forbidden", "text/plain")
            return

        if not file_path.exists() or not file_path.is_file():
            await self._send_http(writer, 404, b"404 Not Found", "text/plain")
            return

        mime = MIME_OVERRIDES.get(file_path.suffix.lower()) or mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        await self._send_http(writer, 200, file_path.read_bytes(), mime)

    async def _send_json(self, writer: asyncio.StreamWriter, status: int, data: Dict[str, Any]) -> None:
        await self._send_http(writer, status, json.dumps(data).encode("utf-8"), "application/json; charset=utf-8")

    async def _send_http(self, writer: asyncio.StreamWriter, status: int, body: bytes, content_type: str) -> None:
        reasons = {200: "OK", 201: "Created", 204: "No Content", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 500: "Internal Server Error", 503: "Service Unavailable"}
        reason = reasons.get(status, "OK")
        header = (
            f"HTTP/1.1 {status} {reason}\r\n"
            f"Content-Type: {content_type}\r\n"
            f"Content-Length: {len(body)}\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n"
            "Access-Control-Allow-Headers: Content-Type\r\n"
            "Cache-Control: no-cache\r\n"
            "Connection: close\r\n\r\n"
        )
        writer.write(header.encode("ascii") + body)
        await writer.drain()
