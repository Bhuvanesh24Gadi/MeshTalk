/**
 * MeshTalk Unified Distributed Client-Server Engine
 * Automatically connects to the Python Multi-Node WebSocket + REST Backend when running `python3 run.py`,
 * and seamlessly falls back to a real cross-tab BroadcastChannel + localStorage Distributed Engine
 * when opened directly as static HTML files.
 */
(function () {
  const STORE_KEY = "meshtalk_local_state_v1";
  const PROFILE_KEY = "meshtalk_profile_v1";
  const PREFS_KEY = "meshtalk_prefs";
  const CHANNEL_NAME = "meshtalk_distributed_bus_v1";

  const DEFAULT_PROFILE = {
    username: "Architect",
    role: "Distributed Systems Engineer",
    bio: "Exploring fault-tolerant client-server chat architecture.",
    color: "#2563eb",
    status: "online",
    preferredNode: "auto",
  };

  const DEFAULT_PREFS = {
    density: "comfortable",
    sound: true,
    showBadges: true,
    apiBase: "",
  };

  function nowSec() {
    return Date.now() / 1000;
  }

  function makeId(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function defaultLocalState() {
    const t = nowSec();
    return {
      rooms: [
        { id: "general", name: "#general", description: "Primary cluster-wide engineering lobby", room_type: "channel", created_at: t - 3600 },
        { id: "distributed-systems", name: "#distributed-systems", description: "Consensus, replication, and client-server chat design", room_type: "channel", created_at: t - 3500 },
        { id: "architecture", name: "#architecture", description: "Load balancers, WebSocket gateways, and Pub/Sub brokers", room_type: "channel", created_at: t - 3400 },
        { id: "incidents", name: "#incidents", description: "Live failover drills, latency alerts, and chaos engineering", room_type: "channel", created_at: t - 3300 },
        { id: "dm-aanya", name: "@Aanya Sharma", description: "Direct message channel with Systems Architect", room_type: "dm", created_at: t - 3200 },
        { id: "dm-rohan", name: "@Rohan Verma", description: "Direct message channel with SRE Lead", room_type: "dm", created_at: t - 3100 },
      ],
      messages: [
        {
          id: "msg_seed_001",
          room_id: "general",
          sender: "Aanya Sharma",
          sender_color: "#2563eb",
          content: "Welcome to MeshTalk! Every message here routes through our Load Balancer -> Chat Node -> Pub/Sub Broker -> Replicated Store.",
          timestamp: t - 900,
          lamport: 1,
          origin_node: "node-us-east",
          msg_type: "text",
          reply_to: null,
          attachment: null,
          reactions: { "🚀": ["Rohan Verma", "Priya Nair"] },
          pinned: true,
          edited: false,
          trace: [
            { hop: "Client SDK", detail: "WebSocket frame sent", ms: 3 },
            { hop: "Load Balancer", detail: "Round-Robin -> node-us-east", ms: 4 },
            { hop: "node-us-east", detail: "Stamped Lamport L=1", ms: 5 },
            { hop: "Pub/Sub Broker", detail: "Fan-out to 3 healthy nodes", ms: 8 },
            { hop: "Replicated DB", detail: "Quorum write ACK (2/3)", ms: 6 },
          ],
        },
        {
          id: "msg_seed_002",
          room_id: "general",
          sender: "Rohan Verma",
          sender_color: "#059669",
          content: "Try opening Cluster Monitor and taking down a server node — clients automatically fail over to healthy nodes with zero message loss!",
          timestamp: t - 600,
          lamport: 2,
          origin_node: "node-eu-west",
          msg_type: "text",
          reply_to: null,
          attachment: null,
          reactions: { "👍": ["Aanya Sharma"] },
          pinned: false,
          edited: false,
          trace: [
            { hop: "Client SDK", detail: "WebSocket frame sent", ms: 4 },
            { hop: "Load Balancer", detail: "Consistent Hash -> node-eu-west", ms: 3 },
            { hop: "node-eu-west", detail: "Stamped Lamport L=2", ms: 6 },
            { hop: "Pub/Sub Broker", detail: "Fan-out to 3 healthy nodes", ms: 7 },
            { hop: "Replicated DB", detail: "Quorum write ACK (2/3)", ms: 5 },
          ],
        },
        {
          id: "msg_seed_003",
          room_id: "distributed-systems",
          sender: "Priya Nair",
          sender_color: "#7c3aed",
          content: "Lamport logical clocks guarantee causal ordering (a -> b implies L(a) < L(b)), even when physical server clocks drift across regions.",
          timestamp: t - 420,
          lamport: 3,
          origin_node: "node-ap-south",
          msg_type: "text",
          reply_to: null,
          attachment: null,
          reactions: { "🔥": ["Aanya Sharma"] },
          pinned: true,
          edited: false,
          trace: [
            { hop: "Client SDK", detail: "WebSocket frame sent", ms: 3 },
            { hop: "Load Balancer", detail: "Least-Conn -> node-ap-south", ms: 4 },
            { hop: "node-ap-south", detail: "Stamped Lamport L=3", ms: 5 },
            { hop: "Pub/Sub Broker", detail: "Fan-out to 3 healthy nodes", ms: 9 },
            { hop: "Replicated DB", detail: "Quorum write ACK (2/3)", ms: 6 },
          ],
        },
        {
          id: "msg_seed_004",
          room_id: "architecture",
          sender: "Aanya Sharma",
          sender_color: "#2563eb",
          content: "Client -> API Gateway (TLS/WS) -> Regional Chat Node -> Pub/Sub Broker -> Target Nodes -> Connected Clients",
          timestamp: t - 260,
          lamport: 4,
          origin_node: "node-us-east",
          msg_type: "code",
          reply_to: null,
          attachment: null,
          reactions: {},
          pinned: false,
          edited: false,
          trace: [
            { hop: "Client SDK", detail: "Code block frame sent", ms: 3 },
            { hop: "Load Balancer", detail: "Round-Robin -> node-us-east", ms: 4 },
            { hop: "node-us-east", detail: "Stamped Lamport L=4", ms: 5 },
            { hop: "Pub/Sub Broker", detail: "Fan-out to 3 healthy nodes", ms: 7 },
            { hop: "Replicated DB", detail: "Quorum write ACK (2/3)", ms: 5 },
          ],
        },
        {
          id: "msg_seed_005",
          room_id: "dm-aanya",
          sender: "Aanya Sharma",
          sender_color: "#2563eb",
          content: "Hey! Send a DM here anytime to test private channel fan-out across regional server nodes.",
          timestamp: t - 180,
          lamport: 5,
          origin_node: "node-us-east",
          msg_type: "text",
          reply_to: null,
          attachment: null,
          reactions: {},
          pinned: false,
          edited: false,
          trace: [
            { hop: "Client SDK", detail: "DM WebSocket frame", ms: 3 },
            { hop: "Load Balancer", detail: "Sticky Session -> node-us-east", ms: 3 },
            { hop: "node-us-east", detail: "Stamped Lamport L=5", ms: 4 },
            { hop: "Pub/Sub Broker", detail: "Private room fan-out", ms: 6 },
            { hop: "Replicated DB", detail: "Persisted DM log", ms: 5 },
          ],
        },
      ],
      cluster: {
        algorithm: "round_robin",
        lamport_clock: 5,
        injected_latency_ms: 0,
        packet_loss_pct: 0,
        partitioned: false,
        total_messages_routed: 5,
        total_retries: 0,
        avg_latency_ms: 21.3,
        uptime_sec: 120,
        rrIndex: 0,
        nodes: [
          { id: "node-us-east", region: "US-East (Virginia)", status: "online", base_latency_ms: 18, active_clients: 2, messages_handled: 3, cpu_load: 24.5, last_heartbeat: t },
          { id: "node-eu-west", region: "EU-West (Frankfurt)", status: "online", base_latency_ms: 34, active_clients: 1, messages_handled: 1, cpu_load: 18.2, last_heartbeat: t },
          { id: "node-ap-south", region: "AP-South (Bengaluru)", status: "online", base_latency_ms: 12, active_clients: 1, messages_handled: 1, cpu_load: 19.0, last_heartbeat: t },
        ],
        online_users: [
          { client_id: "peer_aanya", username: "Aanya Sharma", status: "online", color: "#2563eb", node_id: "node-us-east" },
          { client_id: "peer_rohan", username: "Rohan Verma", status: "online", color: "#059669", node_id: "node-eu-west" },
          { client_id: "peer_priya", username: "Priya Nair", status: "away", color: "#7c3aed", node_id: "node-ap-south" },
          { client_id: "local_self", username: "Architect", status: "online", color: "#2563eb", node_id: "node-us-east" },
        ],
        logs: [
          { timestamp: t - 50, level: "INFO", source: "Broker", message: "Distributed cluster initialized with 3 regional nodes & quorum store." },
          { timestamp: t - 20, level: "INFO", source: "LoadBalancer", message: "Routing policy active: round_robin across healthy nodes." },
        ],
      },
      feedback: [],
    };
  }

  class MeshClusterEngine {
    constructor() {
      this.mode = "local-mesh"; // "python-cluster" | "local-mesh"
      this.ws = null;
      this.assignedNode = "node-us-east";
      this.listeners = new Set();
      this.typingListeners = new Set();
      this.packetListeners = new Set();
      this.state = this._loadLocalState();
      this.channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
      this._initialized = false;

      if (this.channel) {
        this.channel.onmessage = (ev) => {
          const data = ev.data || {};
          if (data.type === "state_sync") {
            this.state = this._loadLocalState();
            this._emit("state");
          } else if (data.type === "typing") {
            this.typingListeners.forEach((fn) => fn(data));
          } else if (data.type === "packet_pulse") {
            this.packetListeners.forEach((fn) => fn(data));
          }
        };
      }
    }

    getProfile() {
      try {
        return { ...DEFAULT_PROFILE, ...JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}") };
      } catch (_) {
        return { ...DEFAULT_PROFILE };
      }
    }

    saveProfile(partial) {
      const next = { ...this.getProfile(), ...partial };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));

      // Update local self user representation
      const selfUser = this.state.cluster.online_users.find((u) => u.client_id === "local_self");
      if (selfUser) {
        selfUser.username = next.username;
        selfUser.color = next.color;
        selfUser.status = next.status;
        if (next.preferredNode && next.preferredNode !== "auto") {
          const target = this.state.cluster.nodes.find((n) => n.id === next.preferredNode && n.status === "online");
          if (target) {
            selfUser.node_id = target.id;
            this.assignedNode = target.id;
          }
        }
        this._saveLocalState();
      }

      if (this.mode === "python-cluster" && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: "update_profile",
          username: next.username,
          status: next.status,
          color: next.color,
          preferred_node: next.preferredNode,
        }));
      }
      this._emit("profile");
      return next;
    }

    getPreferences() {
      try {
        return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") };
      } catch (_) {
        return { ...DEFAULT_PREFS };
      }
    }

    savePreferences(partial) {
      const next = { ...this.getPreferences(), ...partial };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      if (window.MeshTheme) window.MeshTheme.applyDensity();
      this._emit("prefs");
      return next;
    }

    _apiBase() {
      const prefs = this.getPreferences();
      if (prefs.apiBase && prefs.apiBase.trim()) return prefs.apiBase.trim().replace(/\/$/, "");
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        return window.location.origin;
      }
      return "http://127.0.0.1:8080";
    }

    _loadLocalState() {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
      const fresh = defaultLocalState();
      localStorage.setItem(STORE_KEY, JSON.stringify(fresh));
      return fresh;
    }

    _saveLocalState() {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.state));
      if (this.channel) {
        this.channel.postMessage({ type: "state_sync" });
      }
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    onTyping(fn) {
      this.typingListeners.add(fn);
      return () => this.typingListeners.delete(fn);
    }

    onPacket(fn) {
      this.packetListeners.add(fn);
      return () => this.packetListeners.delete(fn);
    }

    _emit(reason = "state") {
      this.listeners.forEach((fn) => {
        try {
          fn(this.getState(), reason);
        } catch (err) {
          console.error("MeshEngine listener error:", err);
        }
      });
      this._updateGlobalStatusPill();
    }

    _updateGlobalStatusPill() {
      const pill = document.getElementById("globalClusterStatus");
      if (!pill) return;
      const healthy = this.state.cluster.nodes.filter((n) => n.status === "online").length;
      const total = this.state.cluster.nodes.length;
      const dotClass = healthy === 0 ? "danger" : healthy < total || this.state.cluster.partitioned ? "warn" : "";
      const modeTag = this.mode === "python-cluster" ? "Live WS" : "Mesh Sync";
      pill.innerHTML = `<span class="status-dot ${dotClass}"></span><span>${healthy}/${total} Nodes • ${modeTag}</span>`;
    }

    getState() {
      return {
        mode: this.mode,
        assignedNode: this.assignedNode,
        rooms: this.state.rooms,
        messages: this.state.messages,
        cluster: this.state.cluster,
      };
    }

    async init() {
      if (this._initialized) {
        this._emit("state");
        return this.getState();
      }
      this._initialized = true;

      // Try detecting Python Cluster Backend
      const connected = await this.testBackendConnection(true);
      if (connected) {
        this.mode = "python-cluster";
        await this._fetchBootstrap();
        this._connectWebSocket();
      } else {
        this.mode = "local-mesh";
        const profile = this.getProfile();
        const selfUser = this.state.cluster.online_users.find((u) => u.client_id === "local_self");
        if (selfUser) {
          selfUser.username = profile.username;
          selfUser.color = profile.color;
          selfUser.status = profile.status;
          this.assignedNode = selfUser.node_id;
        }
      }
      this._emit("init");
      return this.getState();
    }

    async testBackendConnection(silent = false) {
      const base = this._apiBase();
      if (!base.startsWith("http")) return false;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1400);
        const res = await fetch(`${base}/api/status`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return false;
        const data = await res.json();
        return Boolean(data && data.ok);
      } catch (_) {
        if (!silent && window.MeshToast) {
          window.MeshToast.show("Python backend not detected — running Local Distributed Engine (multi-tab sync active).", "info");
        }
        return false;
      }
    }

    async _fetchBootstrap() {
      const res = await fetch(`${this._apiBase()}/api/bootstrap`);
      if (!res.ok) return;
      const data = await res.json();
      this.state.rooms = data.rooms || [];
      this.state.messages = data.messages || [];
      this.state.cluster = data.cluster || this.state.cluster;
      this._emit("bootstrap");
    }

    _connectWebSocket() {
      try {
        const profile = this.getProfile();
        const base = this._apiBase().replace(/^http/, "ws");
        const qs = new URLSearchParams({
          username: profile.username,
          color: profile.color,
          node: profile.preferredNode || "auto",
        });
        const ws = new WebSocket(`${base}/ws?${qs.toString()}`);
        this.ws = ws;

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.type === "welcome") {
            this.assignedNode = msg.node_id;
            this.state.rooms = msg.rooms;
            this.state.messages = msg.messages;
            this.state.cluster = msg.cluster;
            this._emit("welcome");
          } else if (msg.type === "chat_message") {
            if (!this.state.messages.some((m) => m.id === msg.message.id)) {
              this.state.messages.push(msg.message);
              if (window.MeshAudio) window.MeshAudio.playPing();
            }
            this._firePacketPulse(msg.message.origin_node);
            this._emit("message");
          } else if (msg.type === "message_updated") {
            const idx = this.state.messages.findIndex((m) => m.id === msg.message.id);
            if (idx >= 0) this.state.messages[idx] = msg.message;
            this._emit("message");
          } else if (msg.type === "message_deleted") {
            this.state.messages = this.state.messages.filter((m) => m.id !== msg.id);
            this._emit("message");
          } else if (msg.type === "room_created") {
            if (!this.state.rooms.some((r) => r.id === msg.room.id)) {
              this.state.rooms.push(msg.room);
            }
            this._emit("room");
          } else if (msg.type === "cluster_state") {
            this.state.cluster = msg.cluster;
            this._emit("cluster");
          } else if (msg.type === "node_assigned") {
            this.assignedNode = msg.node_id;
            if (window.MeshToast) window.MeshToast.show(`Rerouted to ${msg.node_id} (${msg.reason})`, "warn");
            this._emit("node");
          } else if (msg.type === "typing") {
            this.typingListeners.forEach((fn) => fn(msg));
          } else if (msg.type === "error") {
            if (window.MeshToast) window.MeshToast.show(msg.message, "error");
          }
        };

        ws.onclose = () => {
          this.ws = null;
        };
      } catch (_) {}
    }

    _firePacketPulse(nodeId) {
      const ev = { type: "packet_pulse", nodeId, ts: Date.now() };
      this.packetListeners.forEach((fn) => fn(ev));
      if (this.channel) this.channel.postMessage(ev);
    }

    _localSelectNode(clientKey, preferredNode) {
      const healthy = this.state.cluster.nodes.filter((n) => n.status === "online");
      if (!healthy.length) return null;
      if (preferredNode && preferredNode !== "auto") {
        const hit = healthy.find((n) => n.id === preferredNode);
        if (hit) return hit;
      }
      const algo = this.state.cluster.algorithm;
      if (algo === "least_connections") {
        return [...healthy].sort((a, b) => a.active_clients - b.active_clients || a.base_latency_ms - b.base_latency_ms)[0];
      }
      if (algo === "consistent_hash") {
        let hash = 0;
        for (let i = 0; i < clientKey.length; i++) hash = (hash * 31 + clientKey.charCodeAt(i)) >>> 0;
        return healthy[hash % healthy.length];
      }
      const idx = (this.state.cluster.rrIndex || 0) % healthy.length;
      this.state.cluster.rrIndex = (idx + 1) % healthy.length;
      return healthy[idx];
    }

    _localAddLog(level, source, message) {
      this.state.cluster.logs.unshift({ timestamp: nowSec(), level, source, message });
      if (this.state.cluster.logs.length > 80) this.state.cluster.logs.length = 80;
    }

    _localRecalcStats() {
      const healthy = this.state.cluster.nodes.filter((n) => n.status === "online");
      this.state.cluster.avg_latency_ms = healthy.length
        ? Number((healthy.reduce((s, n) => s + n.base_latency_ms, 0) / healthy.length + this.state.cluster.injected_latency_ms).toFixed(1))
        : 0;
      this.state.cluster.nodes.forEach((n) => {
        n.active_clients = this.state.cluster.online_users.filter((u) => u.node_id === n.id).length;
        n.cpu_load = n.status === "offline" ? 0 : Math.min(96, Number((12 + n.active_clients * 8.5 + (n.messages_handled % 14) * 1.1).toFixed(1)));
      });
    }

    async sendMessage({ room_id, content, msg_type = "text", reply_to = null, attachment = null, senderOverride = null, colorOverride = null, nodeOverride = null }) {
      const profile = this.getProfile();
      const sender = senderOverride || profile.username;
      const sender_color = colorOverride || profile.color;
      const prefNode = nodeOverride || profile.preferredNode || "auto";

      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            room_id,
            sender,
            sender_color,
            content,
            msg_type,
            reply_to,
            attachment,
            origin_node: prefNode,
            lamport: this.state.cluster.lamport_clock,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to send message");
        if (!this.state.messages.some((m) => m.id === data.message.id)) {
          this.state.messages.push(data.message);
        }
        await this._fetchBootstrap();
        this._firePacketPulse(data.message.origin_node);
        return data.message;
      }

      // Local Distributed Engine
      const node = this._localSelectNode(sender, prefNode);
      if (!node) throw new Error("All server nodes are offline! Bring at least one node online in Cluster Monitor.");

      if (this.state.cluster.injected_latency_ms > 0) {
        await new Promise((r) => setTimeout(r, Math.min(this.state.cluster.injected_latency_ms, 800)));
      }

      let retried = false;
      if (this.state.cluster.packet_loss_pct > 0 && Math.random() * 100 < this.state.cluster.packet_loss_pct) {
        retried = true;
        this.state.cluster.total_retries += 1;
        this._localAddLog("WARN", node.id, `Packet dropped (${this.state.cluster.packet_loss_pct}% loss); At-Least-Once retry succeeded.`);
      }

      this.state.cluster.lamport_clock += 1;
      const lamport = this.state.cluster.lamport_clock;
      const healthyCount = this.state.cluster.nodes.filter((n) => n.status === "online").length;
      const extra = this.state.cluster.injected_latency_ms;

      const msg = {
        id: makeId("msg"),
        room_id,
        sender,
        sender_color,
        content,
        timestamp: nowSec(),
        lamport,
        origin_node: node.id,
        msg_type,
        reply_to,
        attachment,
        reactions: {},
        pinned: false,
        edited: false,
        trace: [
          { hop: "Client SDK", detail: `WebSocket frame from ${sender}`, ms: 3 + Math.floor(extra / 4) },
          { hop: "Load Balancer", detail: `${this.state.cluster.algorithm} -> ${node.id}`, ms: 4 + Math.floor(extra / 4) },
          { hop: node.id, detail: `Validated & stamped Lamport L=${lamport}${retried ? " (Retried)" : ""}`, ms: Math.floor(node.base_latency_ms / 2) },
          { hop: "Pub/Sub Broker", detail: `Fan-out to ${healthyCount} healthy node(s)${this.state.cluster.partitioned ? " [PARTITIONED]" : ""}`, ms: 7 + Math.floor(extra / 2) },
          { hop: "Replicated DB", detail: `Quorum write persisted (${room_id})`, ms: 5 },
        ],
      };

      this.state.messages.push(msg);
      node.messages_handled += 1;
      this.state.cluster.total_messages_routed += 1;
      this.assignedNode = node.id;
      this._localRecalcStats();
      this._localAddLog("INFO", node.id, `Routed ${msg.id} in ${room_id} (L=${lamport}) via Pub/Sub Broker.`);
      this._saveLocalState();
      this._firePacketPulse(node.id);
      if (window.MeshAudio) window.MeshAudio.playPing();
      this._emit("message");
      return msg;
    }

    sendTyping(roomId) {
      const profile = this.getProfile();
      const payload = { type: "typing", room_id: roomId, username: profile.username, node_id: this.assignedNode };
      if (this.mode === "python-cluster" && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(payload));
      } else if (this.channel) {
        this.channel.postMessage(payload);
      }
    }

    async createRoom(name, description, roomType = "channel") {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/rooms`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, description, room_type: roomType }),
        });
        const data = await res.json();
        await this._fetchBootstrap();
        return data.room;
      }
      const prefix = roomType === "dm" ? "@" : "#";
      const displayName = name.startsWith(prefix) ? name : `${prefix}${name}`;
      const slug = name.toLowerCase().replace(/^[#@]+/, "").replace(/[^a-z0-9]+/g, "-");
      const id = `${roomType === "dm" ? "dm-" : ""}${slug || makeId("room")}`;
      if (this.state.rooms.some((r) => r.id === id)) return this.state.rooms.find((r) => r.id === id);
      const room = { id, name: displayName, description: description || "Custom distributed room", room_type: roomType, created_at: nowSec() };
      this.state.rooms.push(room);
      this._localAddLog("INFO", "Broker", `Created room ${displayName} and replicated metadata across nodes.`);
      this._saveLocalState();
      this._emit("room");
      return room;
    }

    async toggleReaction(msgId, emoji) {
      const username = this.getProfile().username;
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/messages/${msgId}/react`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emoji, username }),
        });
        await this._fetchBootstrap();
        return;
      }
      const msg = this.state.messages.find((m) => m.id === msgId);
      if (!msg) return;
      msg.reactions = msg.reactions || {};
      const list = msg.reactions[emoji] || [];
      if (list.includes(username)) {
        msg.reactions[emoji] = list.filter((u) => u !== username);
        if (!msg.reactions[emoji].length) delete msg.reactions[emoji];
      } else {
        msg.reactions[emoji] = [...list, username];
      }
      this._saveLocalState();
      this._emit("message");
    }

    async togglePin(msgId) {
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/messages/${msgId}/pin`, { method: "POST" });
        await this._fetchBootstrap();
        return;
      }
      const msg = this.state.messages.find((m) => m.id === msgId);
      if (!msg) return;
      msg.pinned = !msg.pinned;
      this._saveLocalState();
      this._emit("message");
    }

    async editMessage(msgId, newContent) {
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/messages/${msgId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: newContent }),
        });
        await this._fetchBootstrap();
        return;
      }
      const msg = this.state.messages.find((m) => m.id === msgId);
      if (!msg) return;
      msg.content = newContent;
      msg.edited = true;
      this._saveLocalState();
      this._emit("message");
    }

    async deleteMessage(msgId) {
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/messages/${msgId}`, { method: "DELETE" });
        await this._fetchBootstrap();
        return;
      }
      this.state.messages = this.state.messages.filter((m) => m.id !== msgId);
      this._saveLocalState();
      this._emit("message");
    }

    async toggleNode(nodeId) {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/nodes/${nodeId}/toggle`, { method: "POST" });
        const data = await res.json();
        this.state.cluster = data.cluster;
        this._emit("cluster");
        return data.cluster;
      }
      const node = this.state.cluster.nodes.find((n) => n.id === nodeId);
      if (!node) return this.state.cluster;

      if (node.status === "online") {
        node.status = "offline";
        const displaced = this.state.cluster.online_users.filter((u) => u.node_id === nodeId);
        let migrated = 0;
        displaced.forEach((u) => {
          const target = this._localSelectNode(u.username);
          if (target) {
            u.node_id = target.id;
            if (u.client_id === "local_self") this.assignedNode = target.id;
            migrated += 1;
          } else {
            u.node_id = "disconnected";
          }
        });
        this._localAddLog("ERROR", nodeId, `Node went OFFLINE. Automatic failover migrated ${migrated} client(s) to healthy nodes.`);
      } else {
        node.status = "online";
        node.last_heartbeat = nowSec();
        this._localAddLog("INFO", nodeId, `Node recovered ONLINE and rejoined Pub/Sub replication mesh.`);
      }
      this._localRecalcStats();
      this._saveLocalState();
      this._emit("cluster");
      return this.state.cluster;
    }

    async setAlgorithm(algorithm) {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/cluster/algorithm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ algorithm }),
        });
        const data = await res.json();
        this.state.cluster = data.cluster;
        this._emit("cluster");
        return data.cluster;
      }
      this.state.cluster.algorithm = algorithm;
      this._localAddLog("INFO", "LoadBalancer", `Switched routing policy to '${algorithm}'.`);
      this._saveLocalState();
      this._emit("cluster");
      return this.state.cluster;
    }

    async setChaos(latencyMs, lossPct) {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/cluster/chaos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ injected_latency_ms: latencyMs, packet_loss_pct: lossPct }),
        });
        const data = await res.json();
        this.state.cluster = data.cluster;
        this._emit("cluster");
        return data.cluster;
      }
      this.state.cluster.injected_latency_ms = Number(latencyMs);
      this.state.cluster.packet_loss_pct = Number(lossPct);
      this._localRecalcStats();
      this._localAddLog("WARN", "ChaosEngine", `Updated network profile: +${latencyMs}ms latency, ${lossPct}% packet loss.`);
      this._saveLocalState();
      this._emit("cluster");
      return this.state.cluster;
    }

    async togglePartition() {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/cluster/partition`, { method: "POST" });
        const data = await res.json();
        this.state.cluster = data.cluster;
        this._emit("cluster");
        return data.cluster;
      }
      this.state.cluster.partitioned = !this.state.cluster.partitioned;
      const apNode = this.state.cluster.nodes.find((n) => n.id === "node-ap-south");
      if (this.state.cluster.partitioned) {
        if (apNode && apNode.status === "online") apNode.status = "partitioned";
        this._localAddLog("WARN", "Network", "Split-brain partition injected: node-ap-south isolated from US/EU quorum.");
      } else {
        if (apNode && apNode.status === "partitioned") apNode.status = "online";
        this._localAddLog("INFO", "Network", "Partition healed. Lamport clocks and replication logs reconciled.");
      }
      this._localRecalcStats();
      this._saveLocalState();
      this._emit("cluster");
      return this.state.cluster;
    }

    async runStressTest(count = 10, roomId = "incidents") {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/cluster/stress-test`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ count, room_id: roomId }),
        });
        const data = await res.json();
        await this._fetchBootstrap();
        return data;
      }
      let sent = 0;
      for (let i = 1; i <= count; i++) {
        try {
          await this.sendMessage({
            room_id: roomId,
            content: `[Stress Burst #${i}/${count}] Concurrent client-server payload routed via ${this.state.cluster.algorithm}.`,
            senderOverride: `LoadBot-${((i - 1) % 3) + 1}`,
            colorOverride: "#d97706",
            nodeOverride: "auto",
          });
          sent += 1;
        } catch (_) {
          break;
        }
      }
      return { sent, cluster: this.state.cluster };
    }

    async simulatePeerMessage(roomId) {
      const peers = [
        { name: "Aanya Sharma", color: "#2563eb", node: "node-us-east", lines: [
          "Just verified Pub/Sub fan-out latency across US-East and AP-South — holding steady under 25ms!",
          "Remember that consistent hashing keeps room affinity warm on regional nodes.",
          "Our heartbeat monitor detects dead server nodes within 3 missed intervals and triggers failover.",
        ]},
        { name: "Rohan Verma", color: "#059669", node: "node-eu-west", lines: [
          "EU-West node replicated the latest batch to SQLite quorum cleanly.",
          "If you inject 20% packet loss in Cluster Monitor, watch the At-Least-Once retry indicator kick in.",
          "TCP/WebSockets preserve ordered byte delivery between Client and Gateway, while Lamport clocks order cross-node events.",
        ]},
        { name: "Priya Nair", color: "#7c3aed", node: "node-ap-south", lines: [
          "Testing AP-South regional routing from Bengaluru — super crisp response times!",
          "Click 'Inspect Trace' on any message to see every hop from Client SDK to Replicated DB.",
          "Horizontal scaling works because chat nodes remain decoupled via the Pub/Sub Broker.",
        ]},
      ];
      const peer = peers[Math.floor(Math.random() * peers.length)];
      const line = peer.lines[Math.floor(Math.random() * peer.lines.length)];
      this.typingListeners.forEach((fn) => fn({ room_id: roomId, username: peer.name, node_id: peer.node }));
      await new Promise((r) => setTimeout(r, 650));
      return this.sendMessage({
        room_id: roomId,
        content: line,
        senderOverride: peer.name,
        colorOverride: peer.color,
        nodeOverride: peer.node,
      });
    }

    async clearLogs() {
      if (this.mode === "python-cluster") {
        const res = await fetch(`${this._apiBase()}/api/logs/clear`, { method: "POST" });
        const data = await res.json();
        this.state.cluster = data.cluster;
        this._emit("cluster");
        return;
      }
      this.state.cluster.logs = [];
      this._saveLocalState();
      this._emit("cluster");
    }

    async submitFeedback(name, email, message) {
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/feedback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, message }),
        });
        return true;
      }
      this.state.feedback = this.state.feedback || [];
      this.state.feedback.push({ name, email, message, created_at: nowSec() });
      this._saveLocalState();
      return true;
    }

    async resetDemoData() {
      if (this.mode === "python-cluster") {
        await fetch(`${this._apiBase()}/api/reset`, { method: "POST" });
        await this._fetchBootstrap();
        return;
      }
      this.state = defaultLocalState();
      this._saveLocalState();
      this._emit("reset");
    }
  }

  window.MeshEngine = new MeshClusterEngine();
})();
