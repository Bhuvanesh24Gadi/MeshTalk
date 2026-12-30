/**
 * MeshTalk Home Page Controller
 */
(function () {
  const STEPS = [
    {
      title: "Client Handshake & Gateway Routing",
      desc: "The browser or mobile client opens a persistent RFC 6455 WebSocket upgrade request to the API Gateway. The Load Balancer evaluates active health checks and selects the optimal regional Chat Server Node using Round Robin, Least Connections, or Consistent Hashing.",
      code: `GET /ws?username=Architect&node=auto HTTP/1.1
Upgrade: websocket
Connection: Upgrade

-> LoadBalancer [round_robin] assigned: node-us-east (18ms RTT)`,
    },
    {
      title: "Regional Chat Server Ingestion",
      desc: "The assigned Chat Server Node authenticates the active socket session, sanitizes the payload, increments the distributed Lamport Logical Clock (max(local, client) + 1), and attaches routing metadata for end-to-end observability.",
      code: `{
  "id": "msg_9a4f2c1b",
  "room_id": "general",
  "origin_node": "node-us-east",
  "lamport": 14,
  "status": "VALIDATED"
}`,
    },
    {
      title: "Pub/Sub Message Broker Fan-Out",
      desc: "Because clients in the same room may be connected to different regional servers, the origin node publishes the message to the Pub/Sub Broker. The broker fans out the event simultaneously to all healthy subscribed Chat Server Nodes.",
      code: `PUBLISH topic="room:general"
  -> Fan-out node-us-east  [DELIVERED 3ms]
  -> Fan-out node-eu-west  [DELIVERED 8ms]
  -> Fan-out node-ap-south [DELIVERED 9ms]`,
    },
    {
      title: "Durable Replicated Persistence",
      desc: "Concurrently with real-time broadcast, the message is written to the replicated storage engine (SQLite quorum log). If a node crashes or a user reconnects later, full room history and pinned records stay intact.",
      code: `INSERT INTO messages (id, room_id, lamport, origin_node, content)
VALUES ('msg_9a4f2c1b', 'general', 14, 'node-us-east', 'Hello mesh!');
-- Quorum ACK: 2/3 replicas committed (5ms)`,
    },
    {
      title: "Real-Time Client Push & Delivery ACK",
      desc: "Each receiving Chat Server Node pushes the serialized JSON frame down its open local WebSocket connections. Clients render the message in causal Lamport order and display delivery ticks alongside the complete hop trace.",
      code: `{
  "type": "chat_message",
  "delivery": "AT_LEAST_ONCE_ACK",
  "total_latency_ms": 24,
  "hops": 5
}`,
    },
  ];

  let currentStep = 0;

  function renderWalkthrough(idx) {
    currentStep = (idx + STEPS.length) % STEPS.length;
    const step = STEPS[currentStep];
    document.getElementById("wtBadge").textContent = `Stage ${currentStep + 1} of ${STEPS.length}`;
    document.getElementById("wtTitle").textContent = step.title;
    document.getElementById("wtDesc").textContent = step.desc;
    document.getElementById("wtCode").textContent = step.code;

    document.querySelectorAll("#walkthroughSteps .step-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.step) === currentStep);
    });
  }

  function renderStats(state) {
    const healthy = state.cluster.nodes.filter((n) => n.status === "online").length;
    const total = state.cluster.nodes.length;
    document.getElementById("homeHealthyNodes").textContent = `${healthy} / ${total}`;
    document.getElementById("homeModeLabel").textContent = state.mode === "python-cluster" ? "Live Python WS Cluster" : "Local Multi-Tab Mesh Sync";
    document.getElementById("homeTotalMsgs").textContent = String(state.cluster.total_messages_routed);
    document.getElementById("homeLamport").textContent = `L = ${state.cluster.lamport_clock}`;
    document.getElementById("homeLatency").textContent = `${state.cluster.avg_latency_ms} ms`;
    document.getElementById("homeAlgoLabel").textContent = `Policy: ${state.cluster.algorithm}`;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    renderWalkthrough(0);

    document.querySelectorAll("#walkthroughSteps .step-btn").forEach((btn) => {
      btn.addEventListener("click", () => renderWalkthrough(Number(btn.dataset.step)));
    });
    document.getElementById("wtPrevBtn").addEventListener("click", () => renderWalkthrough(currentStep - 1));
    document.getElementById("wtNextBtn").addEventListener("click", () => renderWalkthrough(currentStep + 1));

    // FAQ accordion
    document.querySelectorAll("#faqList .faq-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".faq-item");
        item.classList.toggle("open");
      });
    });

    // Feedback modal
    const modal = document.getElementById("feedbackModal");
    const openModal = () => modal.classList.add("open");
    const closeModal = () => modal.classList.remove("open");

    document.getElementById("openFeedbackBtn").addEventListener("click", openModal);
    document.getElementById("closeFeedbackBtn").addEventListener("click", closeModal);
    document.getElementById("cancelFeedbackBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    document.getElementById("feedbackForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("fbName").value.trim();
      const email = document.getElementById("fbEmail").value.trim();
      const msg = document.getElementById("fbMessage").value.trim();
      await window.MeshEngine.submitFeedback(name, email, msg);
      e.target.reset();
      closeModal();
      window.MeshToast.show("Thank you! Your feedback has been saved.", "success");
    });

    window.MeshEngine.subscribe(renderStats);
    const state = await window.MeshEngine.init();
    renderStats(state);
  });
})();
