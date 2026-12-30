"""Wire protocol helpers, Lamport logical clock, and RFC 6455 WebSocket framing."""

from __future__ import annotations

import base64
import hashlib
import json
import struct
import time
import uuid
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class LamportClock:
    """Thread/async-safe Lamport logical clock for causal ordering across distributed nodes."""

    def __init__(self, initial: int = 0) -> None:
        self._time = initial

    @property
    def value(self) -> int:
        return self._time

    def tick(self) -> int:
        self._time += 1
        return self._time

    def update(self, received_time: int) -> int:
        self._time = max(self._time, int(received_time)) + 1
        return self._time


@dataclass
class ChatMessage:
    id: str
    room_id: str
    sender: str
    sender_color: str
    content: str
    timestamp: float
    lamport: int
    origin_node: str
    msg_type: str = "text"  # text, code, file, system
    reply_to: Optional[Dict[str, str]] = None
    attachment: Optional[Dict[str, Any]] = None
    reactions: Dict[str, List[str]] = field(default_factory=dict)
    pinned: bool = False
    edited: bool = False
    trace: List[Dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def create(
        cls,
        room_id: str,
        sender: str,
        sender_color: str,
        content: str,
        lamport: int,
        origin_node: str,
        msg_type: str = "text",
        reply_to: Optional[Dict[str, str]] = None,
        attachment: Optional[Dict[str, Any]] = None,
        trace: Optional[List[Dict[str, Any]]] = None,
    ) -> "ChatMessage":
        return cls(
            id=f"msg_{uuid.uuid4().hex[:10]}",
            room_id=room_id,
            sender=sender,
            sender_color=sender_color,
            content=content,
            timestamp=time.time(),
            lamport=lamport,
            origin_node=origin_node,
            msg_type=msg_type,
            reply_to=reply_to,
            attachment=attachment,
            reactions={},
            pinned=False,
            edited=False,
            trace=trace or [],
        )


def compute_ws_accept_key(sec_websocket_key: str) -> str:
    """Compute Sec-WebSocket-Accept header per RFC 6455."""
    digest = hashlib.sha1((sec_websocket_key.strip() + WS_GUID).encode("utf-8")).digest()
    return base64.b64encode(digest).decode("ascii")


def encode_ws_frame(payload: bytes, opcode: int = 0x1) -> bytes:
    """Encode a server-to-client WebSocket frame (unmasked per RFC 6455)."""
    header = bytearray()
    header.append(0x80 | (opcode & 0x0F))
    length = len(payload)
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload


def encode_ws_json(data: Dict[str, Any]) -> bytes:
    return encode_ws_frame(json.dumps(data).encode("utf-8"), opcode=0x1)


async def read_ws_frame(reader) -> Optional[tuple[int, bytes]]:
    """Read a single WebSocket frame from an asyncio StreamReader."""
    try:
        first_two = await reader.readexactly(2)
    except Exception:
        return None

    b1, b2 = first_two[0], first_two[1]
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    payload_len = b2 & 0x7F

    if payload_len == 126:
        ext = await reader.readexactly(2)
        payload_len = struct.unpack("!H", ext)[0]
    elif payload_len == 127:
        ext = await reader.readexactly(8)
        payload_len = struct.unpack("!Q", ext)[0]

    mask_key = await reader.readexactly(4) if masked else b""
    payload = await reader.readexactly(payload_len)

    if masked:
        payload = bytes(payload[i] ^ mask_key[i % 4] for i in range(payload_len))

    return opcode, payload
