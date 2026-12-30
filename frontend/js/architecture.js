/**
 * MeshTalk Architecture Blueprint & Protocol Lab Controller
 */
(function () {
  const LAYERS = [
    {
      cat: "Presentation & Edge",
      title: "1. Client SDK (Web / Mobile / CLI)",
      desc: "Maintains a single persistent full-duplex WebSocket connection with the gateway, manages local Lamport clock counters, renders optimistic UI updates, and handles exponential-backoff reconnection.",
      bullets: [
        "Performs RFC 6455 WebSocket handshake and periodic heartbeat pings.",
        "Queues outbound messages locally during transient disconnects.",
        "Renders cross-node messages ordered strictly by Lamport logical timestamp.",
      ],
      failure: "On socket drop, Client SDK automatically reconnects to the Load Balancer and fetches missed room history via REST bootstrap.",
    },
    {
      cat: "Ingress Layer",
      title: "2. API Gateway & L7 Load Balancer",
      desc: "Acts as the single entry point for all clients, terminating TLS, enforcing rate limits, and routing stateful WebSocket connections across healthy regional Chat Server Nodes.",
      bullets: [
        "Supports Round Robin, Least Connections, and Consistent Hashing policies.",
        "Continuously monitors regional node heartbeats and evicts unhealthy nodes.",
        "Isolates internal cluster topology so nodes can scale horizontally without client changes.",
      ],
      failure: "Deployed as an active-active pair behind DNS Anycast/VIP so the gateway itself is never a single point of failure.",
    },
    {
      cat: "Compute Layer",
      title: "3. Regional Chat Server Nodes",
      desc: "Stateless-friendly connection managers deployed across regions (US-East, EU-West, AP-South). Each node holds thousands of active client sockets and translates client frames into Broker events.",
      bullets: [
        "Tracks connected client presence, active room subscriptions, and typing events.",
        "Validates message schemas and updates the monotonic Lamport Logical Clock.",
        "Publishes incoming messages to the Pub/Sub Broker and pushes subscribed fan-out frames to local clients.",
      ],
      failure: "If a Chat Server Node crashes, the Load Balancer immediately migrates all displaced clients to remaining healthy nodes.",
    },
    {
      cat: "Messaging Backbone",
      title: "4. Pub/Sub Message Broker",
      desc: "Decouples regional Chat Server Nodes so a user connected to US-East can talk seamlessly to a teammate connected to AP-South without direct node-to-node mesh explosion.",
      bullets: [
        "Routes messages by room topic (e.g., room:general, dm:aanya).",
        "Supports At-Least-Once delivery semantics with automatic retries under packet loss.",
        "Propagates room creation, edits, pins, and cluster failover state updates.",
      ],
      failure: "Clustered across availability zones with partitioned topic leaders and automatic follower promotion.",
    },
    {
      cat: "Persistence Layer",
      title: "5. Replicated Distributed Datastore",
      desc: "Provides durable storage for chat transcripts, room metadata, reactions, and audit logs so conversation history survives restarts and scales across reads.",
      bullets: [
        "Indexes messages by (room_id, lamport, timestamp) for fast paginated room loading.",
        "Stores full distributed hop traces for debugging and SLA auditing.",
        "Supports quorum writes (e.g. 2/3 replicas) to guarantee durability.",
      ],
      failure: "Read replicas serve history queries while write-ahead logs replay uncommitted entries after recovery.",
    },
    {
      cat: "Control Plane",
      title: "6. Heartbeat & Failover Controller",
      desc: "Continuously tracks node liveness, CPU/socket load, and network partitions to preserve availability and reconcile clocks once partitions heal.",
      bullets: [
        "Collects periodic node telemetry (active sockets, RTT latency, CPU load).",
        "Triggers automated client migration upon missed heartbeats.",
        "Reconciles divergent logical clocks after split-brain network partitions heal.",
      ],
      failure: "Uses consensus leases (e.g., Raft/ZooKeeper pattern) to prevent false split-brain takeovers.",
    },
  ];

  const SEQ_STEPS = [
    { from: 0, to: 1, label: "1. Client A sends WS Frame (MSG 'Hello!')", caption: "Step 1: Client A sends a JSON WebSocket frame over a persistent TCP socket to the Load Balancer." },
    { from: 1, to: 2, label: "2. Gateway routes -> node-us-east", caption: "Step 2: Load Balancer inspects healthy nodes and forwards the frame to node-us-east (18ms RTT)." },
    { from: 2, to: 3, label: "3. Stamp Lamport L=n & Publish", caption: "Step 3: node-us-east validates the session, increments Lamport Clock L=n, and publishes to the Pub/Sub Broker." },
    { from: 3, to: 4, label: "4. Broker Fan-Out -> node-ap-south", caption: "Step 4: Pub/Sub Broker persists to Replicated DB and fans out the message to subscribed node-ap-south." },
    { from: 4, to: 5, label: "5. Push WS Frame -> Client B (ACK ✓✓)", caption: "Step 5: node-ap-south pushes the message over Client B's open WebSocket and returns At-Least-Once ACK." },
  ];

  const QUIZ = [
    {
      q: "Why does a scalable distributed chat system place a Pub/Sub Message Broker behind regional Chat Server Nodes?",
      options: [
        "To replace TCP with raw HTML pages",
        "To decouple server nodes so users on different servers exchange messages in real time without O(N²) server connections",
        "To store CSS stylesheets on client devices",
        "To prevent clients from ever reconnecting",
      ],
      answer: 1,
      exp: "A Pub/Sub Broker decouples Chat Nodes so each node only subscribes to active room topics, enabling seamless cross-node messaging.",
    },
    {
      q: "What problem do Lamport Logical Clocks solve in a distributed chat cluster?",
      options: [
        "Encrypting user passwords",
        "Compressing uploaded image attachments",
        "Establishing causal message ordering even when physical server clocks drift",
        "Assigning static IP addresses to routers",
      ],
      answer: 2,
      exp: "Physical clocks drift across servers; Lamport clocks guarantee causal ordering (if event A happens before B, L(A) < L(B)).",
    },
    {
      q: "Which Load Balancer strategy ensures a specific user or room consistently maps to the same regional server node with minimal remapping when nodes scale?",
      options: ["Consistent Hashing", "Random Drop", "FIFO Queue", "Broadcast Flooding"],
      answer: 0,
      exp: "Consistent Hashing places servers and keys on a hash ring so adding or removing a node only remaps a tiny fraction of connections.",
    },
    {
      q: "Why are WebSockets (RFC 6455) preferred over traditional HTTP Short Polling for real-time chat?",
      options: [
        "WebSockets disable encryption",
        "WebSockets keep a persistent full-duplex TCP connection, eliminating repeated HTTP headers and polling latency",
        "HTTP Polling cannot transfer JSON text",
        "WebSockets do not require a server",
      ],
      answer: 1,
      exp: "WebSockets provide bidirectional low-latency server push over one persistent connection, drastically reducing overhead.",
    },
    {
      q: "Under the CAP theorem, when a network partition splits a regional chat node from the rest of the cluster, what does an AP (Available + Partition-Tolerant) chat system prioritize?",
      options: [
        "Shutting down all chat rooms globally",
        "Allowing local users to keep chatting and reconciling message logs via logical clocks once the partition heals",
        "Deleting the SQLite database permanently",
        "Switching from client-server to offline floppy disks",
      ],
      answer: 1,
      exp: "Most production chat platforms favor Availability (AP) during partitions so users can keep messaging, then reconcile causal history when healed.",
    },
  ];

  let seqStep = 0;
  let seqTimer = null;
  let quizAnswers = {};

  function renderLayer(idx) {
    const l = LAYERS[idx];
    document.getElementById("layerCategory").textContent = l.cat;
    document.getElementById("layerTitle").textContent = l.title;
    document.getElementById("layerDesc").textContent = l.desc;
    document.getElementById("layerBullets").innerHTML = l.bullets.map((b) => `<li>${b}</li>`).join("");
    document.getElementById("layerFailure").textContent = l.failure;
    document.querySelectorAll("#layerList .step-btn").forEach((b, i) => b.classList.toggle("active", i === idx));
  }

  function drawSequence() {
    const canvas = document.getElementById("seqCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = dark ? "#0f172a" : "#f8fafc";
    ctx.fillRect(0, 0, w, h);

    const actors = ["Client A", "Load Balancer", "node-us-east", "Pub/Sub Broker", "node-ap-south", "Client B"];
    const spacing = (w - 120) / (actors.length - 1);
    const xs = actors.map((_, i) => 60 + spacing * i);

    actors.forEach((name, i) => {
      const x = xs[i];
      ctx.fillStyle = dark ? "#1e293b" : "#ffffff";
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(x - 54, 16, 108, 34, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dark ? "#f8fafc" : "#0f172a";
      ctx.font = "bold 11.5px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(name, x, 37);

      ctx.strokeStyle = dark ? "#334155" : "#cbd5e1";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x, 52);
      ctx.lineTo(x, h - 18);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    for (let i = 0; i < seqStep; i++) {
      const s = SEQ_STEPS[i];
      const y = 84 + i * 38;
      const x1 = xs[s.from];
      const x2 = xs[s.to];
      const isCurrent = i === seqStep - 1;
      ctx.strokeStyle = isCurrent ? "#2563eb" : "#10b981";
      ctx.lineWidth = isCurrent ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      // Arrowhead
      const dir = x2 > x1 ? 1 : -1;
      ctx.fillStyle = isCurrent ? "#2563eb" : "#10b981";
      ctx.beginPath();
      ctx.moveTo(x2, y);
      ctx.lineTo(x2 - dir * 10, y - 5);
      ctx.lineTo(x2 - dir * 10, y + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = dark ? "#e2e8f0" : "#0f172a";
      ctx.font = isCurrent ? "bold 11.5px system-ui, sans-serif" : "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.label, (x1 + x2) / 2, y - 8);
    }

    const cap = document.getElementById("seqCaption");
    cap.textContent = seqStep === 0
      ? 'Click "Step Forward" or "Auto Play" to trace a cross-node distributed chat message.'
      : SEQ_STEPS[seqStep - 1].caption;
  }

  function updateCalculator() {
    const tr = document.getElementById("calcTransport").value;
    const ord = document.getElementById("calcOrdering").value;
    const cap = document.getElementById("calcCap").value;

    const trData = {
      websocket: { rtt: 18, overhead: "Very Low (2-6 byte frames)", note: "Ideal for bidirectional real-time chat." },
      longpoll: { rtt: 95, overhead: "High (full HTTP headers per poll)", note: "Good fallback behind restrictive proxies." },
      udp: { rtt: 11, overhead: "Minimal (8-byte header)", note: "Lowest latency, but requires custom reliability & ordering." },
    }[tr];

    const ordData = {
      lamport: { extra: 2, guarantee: "Causal ordering across nodes with O(1) integer overhead." },
      vector: { extra: 5, guarantee: "Detects exact concurrency & conflicts; O(N) vector size per node." },
      ntp: { extra: 0, guarantee: "Simple wall-clock timestamps, vulnerable to 10-50ms clock drift." },
    }[ord];

    const capData = {
      ap: { extra: 4, summary: "Prioritizes uptime during network splits; reconciles asynchronously." },
      cp: { extra: 28, summary: "Blocks writes without quorum majority; guarantees linearizable reads." },
    }[cap];

    const totalMs = trData.rtt + ordData.extra + capData.extra;
    document.getElementById("calcOutput").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
        <strong>Estimated End-to-End Delivery:</strong>
        <span class="badge badge-blue">~${totalMs} ms</span>
      </div>
      <div style="margin-bottom:0.35rem;"><strong>Wire Overhead:</strong> ${trData.overhead} — ${trData.note}</div>
      <div style="margin-bottom:0.35rem;"><strong>Ordering Guarantee:</strong> ${ordData.guarantee}</div>
      <div><strong>Partition Behavior:</strong> ${capData.summary}</div>
    `;
  }

  function buildPacketJson() {
    const state = window.MeshEngine.getState();
    const profile = window.MeshEngine.getProfile();
    return {
      protocol: "MESHTALK/1.0",
      type: document.getElementById("pktType").value,
      room_id: document.getElementById("pktRoom").value,
      sender: profile.username,
      origin_node: state.assignedNode || "node-us-east",
      lamport: (state.cluster.lamport_clock || 0) + 1,
      delivery_semantics: "AT_LEAST_ONCE",
      payload: document.getElementById("pktPayload").value,
      timestamp: new Date().toISOString(),
    };
  }

  function refreshPacketPreview() {
    document.getElementById("pktPreview").textContent = JSON.stringify(buildPacketJson(), null, 2);
  }

  function renderQuiz() {
    const container = document.getElementById("quizContainer");
    container.innerHTML = "";
    let score = 0;

    QUIZ.forEach((item, qIdx) => {
      const chosen = quizAnswers[qIdx];
      if (chosen === item.answer) score += 1;

      const card = document.createElement("div");
      card.style.cssText = "padding:1rem 0;border-bottom:1px solid var(--border);";
      card.innerHTML = `<div style="font-weight:700;margin-bottom:0.65rem;">Q${qIdx + 1}. ${item.q}</div>`;

      item.options.forEach((opt, oIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option";
        btn.textContent = opt;
        if (chosen !== undefined) {
          if (oIdx === item.answer) btn.classList.add("correct");
          else if (oIdx === chosen) btn.classList.add("wrong");
        }
        btn.addEventListener("click", () => {
          quizAnswers[qIdx] = oIdx;
          renderQuiz();
        });
        card.appendChild(btn);
      });

      if (chosen !== undefined) {
        const exp = document.createElement("div");
        exp.style.cssText = "font-size:0.85rem;color:var(--text-secondary);margin-top:0.35rem;";
        exp.innerHTML = `${chosen === item.answer ? "✅ <strong>Correct!</strong>" : "❌ <strong>Not quite.</strong>"} ${item.exp}`;
        card.appendChild(exp);
      }
      container.appendChild(card);
    });

    document.getElementById("quizScoreBadge").textContent = `Score: ${score} / ${QUIZ.length}`;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    // Layer Explorer buttons
    const layerList = document.getElementById("layerList");
    LAYERS.forEach((l, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `step-btn ${i === 0 ? "active" : ""}`;
      btn.innerHTML = `<span class="step-num">${i + 1}</span><div><strong>${l.title.replace(/^\d+\.\s*/, "")}</strong><div style="font-size:0.8rem;color:var(--text-secondary);">${l.cat}</div></div>`;
      btn.addEventListener("click", () => renderLayer(i));
      layerList.appendChild(btn);
    });
    renderLayer(0);

    // Sequence Animator controls
    document.getElementById("seqStepBtn").addEventListener("click", () => {
      if (seqStep < SEQ_STEPS.length) seqStep += 1;
      else seqStep = 1;
      drawSequence();
    });
    document.getElementById("seqResetBtn").addEventListener("click", () => {
      clearInterval(seqTimer);
      seqTimer = null;
      seqStep = 0;
      drawSequence();
    });
    document.getElementById("seqPlayBtn").addEventListener("click", () => {
      clearInterval(seqTimer);
      seqStep = 0;
      drawSequence();
      seqTimer = setInterval(() => {
        seqStep += 1;
        drawSequence();
        if (seqStep >= SEQ_STEPS.length) {
          clearInterval(seqTimer);
          seqTimer = null;
        }
      }, 950);
    });

    // Trade-off calculator
    ["calcTransport", "calcOrdering", "calcCap"].forEach((id) => {
      document.getElementById(id).addEventListener("change", updateCalculator);
    });
    updateCalculator();

    // Packet builder
    ["pktType", "pktRoom", "pktPayload"].forEach((id) => {
      document.getElementById(id).addEventListener("input", refreshPacketPreview);
      document.getElementById(id).addEventListener("change", refreshPacketPreview);
    });

    document.getElementById("copyPktBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById("pktPreview").textContent);
        window.MeshToast.show("Wire packet JSON copied!", "success");
      } catch (_) {
        window.MeshToast.show("JSON ready in preview box.", "info");
      }
    });

    document.getElementById("injectPktBtn").addEventListener("click", async () => {
      const pkt = buildPacketJson();
      try {
        await window.MeshEngine.sendMessage({
          room_id: pkt.room_id,
          content: `[${pkt.type}] ${pkt.payload}`,
          msg_type: pkt.type === "MSG_SEND" ? "text" : "code",
        });
        refreshPacketPreview();
        window.MeshToast.show(`Injected ${pkt.type} packet live into #${pkt.room_id}! Check Live Chat or Cluster Monitor.`, "success");
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      }
    });

    // Quiz
    document.getElementById("resetQuizBtn").addEventListener("click", () => {
      quizAnswers = {};
      renderQuiz();
      window.MeshToast.show("Quiz reset!", "info");
    });
    renderQuiz();

    window.addEventListener("meshtalk:themechange", drawSequence);
    await window.MeshEngine.init();
    refreshPacketPreview();
    drawSequence();
  });
})();
