/**
 * MeshTalk Distributed Cluster Monitor & Live Topology Canvas Controller
 */
(function () {
  let logFilter = "ALL";
  let packets = []; // animated dots moving along topology paths

  function isDark() {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  function spawnPacketAnimation(nodeId) {
    const idxMap = { "node-us-east": 0, "node-eu-west": 1, "node-ap-south": 2 };
    const nodeIdx = idxMap[nodeId] ?? 0;
    packets.push({ nodeIdx, progress: 0, color: "#3b82f6" });
    packets.push({ nodeIdx, progress: -0.18, color: "#8b5cf6" });
  }

  function renderMetrics(state) {
    const c = state.cluster;
    const healthy = c.nodes.filter((n) => n.status === "online").length;
    document.getElementById("cmHealthy").textContent = `${healthy} / ${c.nodes.length}`;
    document.getElementById("cmPartitionBadge").textContent = c.partitioned ? "⚠️ Split-Brain Partition Active" : "Mesh Fully Connected";
    document.getElementById("cmTotalMsgs").textContent = String(c.total_messages_routed);
    document.getElementById("cmLamport").textContent = `Lamport Clock L = ${c.lamport_clock}`;
    document.getElementById("cmLatency").textContent = `${c.avg_latency_ms} ms`;
    document.getElementById("cmChaosLabel").textContent = `Injected: +${c.injected_latency_ms} ms`;
    document.getElementById("cmRetries").textContent = String(c.total_retries || 0);
    document.getElementById("cmLossLabel").textContent = `Packet Loss: ${c.packet_loss_pct}%`;
    document.getElementById("cmAlgoPill").textContent = `Load Balancer: ${c.algorithm}`;

    document.getElementById("latencySlider").value = c.injected_latency_ms;
    document.getElementById("latencySliderVal").textContent = `${c.injected_latency_ms} ms`;
    document.getElementById("lossSlider").value = c.packet_loss_pct;
    document.getElementById("lossSliderVal").textContent = `${c.packet_loss_pct}%`;

    const partBtn = document.getElementById("togglePartitionBtn");
    partBtn.textContent = c.partitioned ? "✅ Heal Network Partition" : "✂️ Inject Split-Brain Partition";
    partBtn.className = `btn ${c.partitioned ? "btn-success" : "btn-danger"} btn-sm`;

    document.querySelectorAll(".algo-btn").forEach((btn) => {
      btn.className = `btn ${btn.dataset.algo === c.algorithm ? "btn-primary" : "btn-secondary"} btn-sm algo-btn`;
    });
  }

  function renderNodeCards(state) {
    const grid = document.getElementById("nodeCardsGrid");
    grid.innerHTML = "";
    state.cluster.nodes.forEach((node) => {
      const online = node.status === "online";
      const badgeCls = online ? "badge-green" : node.status === "partitioned" ? "badge-amber" : "badge-red";
      const card = document.createElement("article");
      card.className = "card";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
          <strong style="font-size:1.02rem;">${node.id}</strong>
          <span class="badge ${badgeCls}">${node.status.toUpperCase()}</span>
        </div>
        <div style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:0.75rem;">${node.region} • Base RTT ${node.base_latency_ms}ms</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin-bottom:0.75rem;">
          <div style="background:var(--bg-subtle);padding:0.5rem;border-radius:8px;">
            <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;">CLIENTS</div>
            <div style="font-size:1.15rem;font-weight:800;">${node.active_clients}</div>
          </div>
          <div style="background:var(--bg-subtle);padding:0.5rem;border-radius:8px;">
            <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;">MSGS ROUTED</div>
            <div style="font-size:1.15rem;font-weight:800;">${node.messages_handled}</div>
          </div>
        </div>
        <div style="margin-bottom:0.85rem;">
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;margin-bottom:0.25rem;">
            <span>CPU / Socket Load</span><strong>${node.cpu_load}%</strong>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${node.cpu_load}%;background:${online ? "var(--accent)" : "var(--danger)"};"></div></div>
        </div>
        <button type="button" class="btn ${online ? "btn-danger" : "btn-success"} btn-sm" style="width:100%;">
          ${online ? "⚡ Simulate Node Crash" : "🔄 Bring Node Online"}
        </button>
      `;
      card.querySelector("button").addEventListener("click", async () => {
        await window.MeshEngine.toggleNode(node.id);
        window.MeshToast.show(online ? `${node.id} crashed! Clients failed over automatically.` : `${node.id} is back online.`, online ? "warn" : "success");
      });
      grid.appendChild(card);
    });
  }

  function renderLogs(state) {
    const term = document.getElementById("logTerminal");
    const logs = (state.cluster.logs || []).filter((l) => logFilter === "ALL" || l.level === logFilter);
    if (!logs.length) {
      term.innerHTML = `<div style="color:#94a3b8;">No log entries for filter '${logFilter}'.</div>`;
      return;
    }
    term.innerHTML = logs
      .map((l) => {
        const t = new Date(l.timestamp * 1000).toLocaleTimeString();
        return `<div class="log-entry"><span style="color:#64748b;">[${t}]</span><span class="log-${l.level}" style="min-width:48px;font-weight:700;">${l.level}</span><span style="color:#60a5fa;min-width:110px;">[${l.source}]</span><span>${l.message}</span></div>`;
      })
      .join("");
  }

  function drawLoadChart(state) {
    const canvas = document.getElementById("loadChartCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const dark = isDark();
    const textCol = dark ? "#e2e8f0" : "#0f172a";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const gridCol = dark ? "#1e293b" : "#e2e8f0";

    const nodes = state.cluster.nodes;
    const maxVal = Math.max(5, ...nodes.map((n) => n.messages_handled));
    const colors = ["#2563eb", "#059669", "#7c3aed"];

    // Horizontal grid lines
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = 26 + ((h - 68) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();
    }

    const barW = 92;
    const gap = (w - 80 - barW * nodes.length) / (nodes.length + 1);
    nodes.forEach((n, i) => {
      const x = 50 + gap * (i + 1) + barW * i;
      const barH = Math.max(8, (n.messages_handled / maxVal) * (h - 78));
      const y = h - 42 - barH;
      ctx.fillStyle = n.status === "offline" ? "#ef4444" : colors[i % colors.length];
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, [8, 8, 0, 0]);
      ctx.fill();

      ctx.fillStyle = textCol;
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${n.messages_handled} msgs`, x + barW / 2, y - 8);

      ctx.fillStyle = mutedCol;
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(n.id, x + barW / 2, h - 18);
    });
  }

  function drawTopologyFrame() {
    const canvas = document.getElementById("topologyCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const state = window.MeshEngine.getState();
    const dark = isDark();
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = dark ? "#0f172a" : "#f8fafc";
    ctx.fillRect(0, 0, w, h);

    const cardBg = dark ? "#1e293b" : "#ffffff";
    const cardBorder = dark ? "#334155" : "#cbd5e1";
    const txtPrimary = dark ? "#f8fafc" : "#0f172a";
    const txtMuted = dark ? "#94a3b8" : "#64748b";

    // Coordinates
    const clients = { x: 110, y: 180 };
    const lb = { x: 325, y: 180 };
    const nodePos = [
      { x: 585, y: 78 },
      { x: 585, y: 180 },
      { x: 585, y: 282 },
    ];
    const broker = { x: 840, y: 132 };
    const db = { x: 840, y: 256 };

    // Draw Links
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#3b82f6";
    ctx.beginPath();
    ctx.moveTo(clients.x + 68, clients.y);
    ctx.lineTo(lb.x - 68, lb.y);
    ctx.stroke();

    state.cluster.nodes.forEach((n, idx) => {
      const p = nodePos[idx];
      const online = n.status === "online";
      const partitioned = n.status === "partitioned";

      // LB -> Node
      ctx.save();
      ctx.strokeStyle = online ? "#3b82f6" : partitioned ? "#f59e0b" : "#ef4444";
      if (!online) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(lb.x + 68, lb.y);
      ctx.lineTo(p.x - 82, p.y);
      ctx.stroke();

      // Node -> Broker
      ctx.strokeStyle = online ? "#8b5cf6" : partitioned ? "#f59e0b" : "#ef4444";
      if (!online || partitioned) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x + 82, p.y);
      ctx.lineTo(broker.x - 74, broker.y);
      ctx.stroke();
      ctx.restore();
    });

    // Broker -> DB
    ctx.strokeStyle = "#10b981";
    ctx.beginPath();
    ctx.moveTo(broker.x, broker.y + 40);
    ctx.lineTo(db.x, db.y - 38);
    ctx.stroke();

    // Helper box
    function drawBox(x, y, bw, bh, title, sub, accent, statusColor) {
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = accent || cardBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, 12);
      ctx.fill();
      ctx.stroke();

      if (statusColor) {
        ctx.fillStyle = statusColor;
        ctx.beginPath();
        ctx.arc(x - bw / 2 + 16, y - bh / 2 + 18, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = txtPrimary;
      ctx.font = "bold 13.5px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(title, x, y - 3);

      ctx.fillStyle = txtMuted;
      ctx.font = "11.5px system-ui, sans-serif";
      ctx.fillText(sub, x, y + 17);
    }

    drawBox(clients.x, clients.y, 136, 76, "Chat Clients", `${state.cluster.online_users.length} Connected`, "#3b82f6", "#10b981");
    drawBox(lb.x, lb.y, 136, 86, "Load Balancer", state.cluster.algorithm, "#2563eb", "#10b981");

    state.cluster.nodes.forEach((n, idx) => {
      const p = nodePos[idx];
      const sc = n.status === "online" ? "#10b981" : n.status === "partitioned" ? "#f59e0b" : "#ef4444";
      drawBox(p.x, p.y, 164, 72, n.id, `${n.status.toUpperCase()} • ${n.active_clients} clients`, sc, sc);
    });

    drawBox(broker.x, broker.y, 150, 76, "Pub/Sub Broker", `Lamport L=${state.cluster.lamport_clock}`, "#7c3aed", state.cluster.partitioned ? "#f59e0b" : "#10b981");
    drawBox(db.x, db.y, 150, 74, "Replicated DB", `${state.cluster.total_messages_routed} Persisted`, "#059669", "#10b981");

    // Animate packets along Clients -> LB -> Node -> Broker -> DB
    packets = packets.filter((pk) => pk.progress <= 1.05);
    packets.forEach((pk) => {
      pk.progress += 0.018;
      if (pk.progress < 0) return;
      const t = pk.progress;
      const nPos = nodePos[pk.nodeIdx] || nodePos[0];
      let px, py;
      if (t < 0.25) {
        const u = t / 0.25;
        px = clients.x + 68 + (lb.x - 68 - (clients.x + 68)) * u;
        py = clients.y;
      } else if (t < 0.55) {
        const u = (t - 0.25) / 0.30;
        px = lb.x + 68 + (nPos.x - 82 - (lb.x + 68)) * u;
        py = lb.y + (nPos.y - lb.y) * u;
      } else if (t < 0.85) {
        const u = (t - 0.55) / 0.30;
        px = nPos.x + 82 + (broker.x - 74 - (nPos.x + 82)) * u;
        py = nPos.y + (broker.y - nPos.y) * u;
      } else {
        const u = Math.min(1, (t - 0.85) / 0.15);
        px = broker.x;
        py = broker.y + 40 + (db.y - 38 - (broker.y + 40)) * u;
      }
      ctx.fillStyle = pk.color;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    requestAnimationFrame(drawTopologyFrame);
  }

  function renderAll(state) {
    renderMetrics(state);
    renderNodeCards(state);
    renderLogs(state);
    drawLoadChart(state);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    // Load Balancer algorithm buttons
    document.querySelectorAll(".algo-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await window.MeshEngine.setAlgorithm(btn.dataset.algo);
        window.MeshToast.show(`Load Balancer policy changed to ${btn.dataset.algo}.`, "success");
      });
    });

    // Sliders
    const latSlider = document.getElementById("latencySlider");
    const lossSlider = document.getElementById("lossSlider");
    latSlider.addEventListener("input", () => { document.getElementById("latencySliderVal").textContent = `${latSlider.value} ms`; });
    lossSlider.addEventListener("input", () => { document.getElementById("lossSliderVal").textContent = `${lossSlider.value}%`; });

    document.getElementById("applyChaosBtn").addEventListener("click", async () => {
      await window.MeshEngine.setChaos(Number(latSlider.value), Number(lossSlider.value));
      window.MeshToast.show("Updated simulated network latency & packet loss.", "warn");
    });

    document.getElementById("resetChaosBtn").addEventListener("click", async () => {
      await window.MeshEngine.setChaos(0, 0);
      window.MeshToast.show("Network conditions restored to normal (0ms, 0% loss).", "success");
    });

    document.getElementById("togglePartitionBtn").addEventListener("click", async () => {
      const state = await window.MeshEngine.togglePartition();
      window.MeshToast.show(state.partitioned ? "Split-brain network partition injected!" : "Network partition healed!", state.partitioned ? "warn" : "success");
    });

    document.getElementById("sendPingPacketBtn").addEventListener("click", async () => {
      try {
        const msg = await window.MeshEngine.sendMessage({
          room_id: "incidents",
          content: "Health-check ping routed from Cluster Monitor.",
          senderOverride: "ClusterMonitor",
          colorOverride: "#2563eb",
          nodeOverride: "auto",
        });
        spawnPacketAnimation(msg.origin_node);
        window.MeshToast.show(`Ping routed through ${msg.origin_node} (L=${msg.lamport}).`, "success");
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      }
    });

    document.getElementById("runStressTestBtn").addEventListener("click", async () => {
      const btn = document.getElementById("runStressTestBtn");
      btn.disabled = true;
      btn.textContent = "Running Stress Burst...";
      try {
        const res = await window.MeshEngine.runStressTest(12, "incidents");
        ["node-us-east", "node-eu-west", "node-ap-south"].forEach((id, i) => {
          setTimeout(() => spawnPacketAnimation(id), i * 160);
        });
        window.MeshToast.show(`Stress test routed ${res.sent} distributed messages!`, "success");
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "⚡ Fire Stress Test (12 Msgs)";
      }
    });

    // Log filters, export, clear
    document.querySelectorAll(".log-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        logFilter = btn.dataset.level;
        document.querySelectorAll(".log-filter-btn").forEach((b) => {
          b.className = `btn ${b.dataset.level === logFilter ? "btn-primary" : "btn-secondary"} btn-sm log-filter-btn`;
        });
        renderLogs(window.MeshEngine.getState());
      });
    });

    document.getElementById("exportLogsBtn").addEventListener("click", () => {
      const logs = window.MeshEngine.getState().cluster.logs || [];
      const blob = new Blob([JSON.stringify(logs, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "meshtalk-cluster-logs.json";
      a.click();
      URL.revokeObjectURL(a.href);
      window.MeshToast.show("Cluster logs downloaded.", "success");
    });

    document.getElementById("clearLogsBtn").addEventListener("click", async () => {
      await window.MeshEngine.clearLogs();
      window.MeshToast.show("Cluster logs cleared.", "info");
    });

    window.MeshEngine.onPacket((ev) => spawnPacketAnimation(ev.nodeId));
    window.MeshEngine.subscribe(renderAll);
    window.addEventListener("meshtalk:themechange", () => drawLoadChart(window.MeshEngine.getState()));

    const state = await window.MeshEngine.init();
    renderAll(state);
    requestAnimationFrame(drawTopologyFrame);
  });
})();
