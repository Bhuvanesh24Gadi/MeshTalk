/**
 * MeshTalk Live Distributed Chat Workspace Controller
 */
(function () {
  const EMOJIS = ["👍", "🚀", "🔥", "👀", "💡", "🎉", "✅", "⚡", "🛰️", "🔒", "🧠", "❤️", "😂", "👏", "🛠️", "📡"];
  let activeRoomId = "general";
  let replyTarget = null;
  let pendingAttachment = null;
  let inspectedMsgId = null;
  let searchQuery = "";
  let typingTimer = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(ts) {
    return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function renderProfileHeader(state) {
    const profile = window.MeshEngine.getProfile();
    const avatar = document.getElementById("chatUserAvatar");
    avatar.textContent = (profile.username || "A")[0].toUpperCase();
    avatar.style.background = profile.color;
    document.getElementById("chatUserName").textContent = profile.username;
    document.getElementById("chatAssignedNode").textContent = `Connected: ${state.assignedNode}`;
    document.getElementById("chatNodeSelect").value = profile.preferredNode || "auto";
  }

  function renderRooms(state) {
    const chList = document.getElementById("channelList");
    const dmList = document.getElementById("dmList");
    chList.innerHTML = "";
    dmList.innerHTML = "";

    state.rooms.forEach((room) => {
      const count = state.messages.filter((m) => m.room_id === room.id).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `room-item ${room.id === activeRoomId ? "active" : ""}`;
      btn.innerHTML = `<span>${escapeHtml(room.name)}</span><span class="badge">${count}</span>`;
      btn.addEventListener("click", () => {
        activeRoomId = room.id;
        replyTarget = null;
        updateReplyBar();
        renderAll(window.MeshEngine.getState());
      });
      if (room.room_type === "dm") dmList.appendChild(btn);
      else chList.appendChild(btn);
    });

    const active = state.rooms.find((r) => r.id === activeRoomId) || state.rooms[0];
    if (active) {
      activeRoomId = active.id;
      document.getElementById("activeRoomName").textContent = active.name;
      document.getElementById("activeRoomDesc").textContent = active.description;
    }
  }

  function renderMessages(state) {
    const profile = window.MeshEngine.getProfile();
    const prefs = window.MeshEngine.getPreferences();
    const listEl = document.getElementById("messageList");
    const allRoomMsgs = state.messages.filter((m) => m.room_id === activeRoomId);
    const pinnedMsgs = allRoomMsgs.filter((m) => m.pinned);

    document.getElementById("roomMsgCount").textContent = `${allRoomMsgs.length} msgs`;
    document.getElementById("pinnedCount").textContent = String(pinnedMsgs.length);

    // Pinned drawer content
    const pinnedList = document.getElementById("pinnedList");
    pinnedList.innerHTML = pinnedMsgs.length
      ? pinnedMsgs.map((m) => `<div><strong>${escapeHtml(m.sender)}:</strong> ${escapeHtml(m.content)}</div>`).join("")
      : `<div style="color:var(--text-muted);">No pinned messages in this room yet.</div>`;

    const filtered = searchQuery
      ? allRoomMsgs.filter((m) =>
          m.content.toLowerCase().includes(searchQuery) ||
          m.sender.toLowerCase().includes(searchQuery) ||
          m.origin_node.toLowerCase().includes(searchQuery)
        )
      : allRoomMsgs;

    if (!filtered.length) {
      listEl.innerHTML = `<div style="text-align:center;padding:2.5rem 1rem;color:var(--text-muted);">No messages match in this room yet. Send one below or click <strong>Simulate Peer</strong>!</div>`;
      return;
    }

    listEl.innerHTML = "";
    filtered.forEach((msg) => {
      const card = document.createElement("article");
      card.className = `msg-card ${msg.pinned ? "pinned" : ""}`;

      const isOwn = msg.sender === profile.username;
      const metaBadges = prefs.showBadges !== false
        ? `<span class="badge badge-blue">${escapeHtml(msg.origin_node)}</span><span class="badge badge-purple">L=${msg.lamport}</span>`
        : "";

      const replyHtml = msg.reply_to
        ? `<div class="msg-reply-quote">↩ Replying to <strong>${escapeHtml(msg.reply_to.sender)}</strong>: ${escapeHtml(msg.reply_to.snippet)}</div>`
        : "";

      const bodyHtml = msg.msg_type === "code"
        ? `<pre class="msg-code">${escapeHtml(msg.content)}</pre>`
        : `<div class="msg-content">${escapeHtml(msg.content)}${msg.edited ? ' <span style="font-size:0.74rem;color:var(--text-muted);">(edited)</span>' : ""}</div>`;

      let attachHtml = "";
      if (msg.attachment) {
        if (msg.attachment.dataUrl && msg.attachment.type && msg.attachment.type.startsWith("image/")) {
          attachHtml = `<div style="margin-top:0.5rem;"><img src="${msg.attachment.dataUrl}" alt="${escapeHtml(msg.attachment.name)}" style="max-height:180px;border-radius:8px;border:1px solid var(--border);" /><div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.2rem;">📎 ${escapeHtml(msg.attachment.name)} (${escapeHtml(msg.attachment.sizeLabel)})</div></div>`;
        } else {
          attachHtml = `<div class="badge" style="margin-top:0.45rem;">📎 ${escapeHtml(msg.attachment.name)} • ${escapeHtml(msg.attachment.sizeLabel)}</div>`;
        }
      }

      const reactionsHtml = Object.entries(msg.reactions || {})
        .map(([emoji, users]) => {
          const activeCls = users.includes(profile.username) ? "active" : "";
          return `<button type="button" class="reaction-pill ${activeCls}" data-act="react" data-emoji="${emoji}" data-id="${msg.id}">${emoji} ${users.length}</button>`;
        })
        .join("");

      card.innerHTML = `
        <div class="msg-avatar" style="background:${escapeHtml(msg.sender_color || "#2563eb")};">${escapeHtml((msg.sender || "?")[0].toUpperCase())}</div>
        <div class="msg-body">
          <div class="msg-meta">
            <span class="msg-sender">${escapeHtml(msg.sender)}</span>
            <span class="msg-time">${formatTime(msg.timestamp)}</span>
            ${metaBadges}
            ${msg.pinned ? '<span class="badge badge-amber">📌 Pinned</span>' : ""}
            <span class="msg-time" title="At-Least-Once Broker ACK">✓✓</span>
          </div>
          ${replyHtml}
          ${bodyHtml}
          ${attachHtml}
          <div class="msg-actions">
            ${reactionsHtml}
            <button type="button" class="btn btn-ghost btn-sm" data-act="quick-react" data-emoji="👍" data-id="${msg.id}" title="React 👍">👍</button>
            <button type="button" class="btn btn-ghost btn-sm" data-act="quick-react" data-emoji="🚀" data-id="${msg.id}" title="React 🚀">🚀</button>
            <button type="button" class="btn btn-ghost btn-sm" data-act="reply" data-id="${msg.id}">Reply</button>
            <button type="button" class="btn btn-ghost btn-sm" data-act="pin" data-id="${msg.id}">${msg.pinned ? "Unpin" : "Pin"}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-act="trace" data-id="${msg.id}">🔍 Trace</button>
            ${isOwn ? `<button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="${msg.id}">Edit</button><button type="button" class="btn btn-ghost btn-sm" data-act="delete" data-id="${msg.id}" style="color:var(--danger);">Delete</button>` : ""}
          </div>
        </div>
      `;
      listEl.appendChild(card);
    });

    // Bind message card action buttons
    listEl.querySelectorAll("[data-act]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const msg = state.messages.find((m) => m.id === id);
        if (!msg) return;

        if (act === "react" || act === "quick-react") {
          await window.MeshEngine.toggleReaction(id, btn.dataset.emoji);
        } else if (act === "reply") {
          replyTarget = { id: msg.id, sender: msg.sender, snippet: msg.content.slice(0, 64) };
          updateReplyBar();
          document.getElementById("chatInput").focus();
        } else if (act === "pin") {
          await window.MeshEngine.togglePin(id);
          window.MeshToast.show(msg.pinned ? "Message unpinned." : "Message pinned across cluster.", "info");
        } else if (act === "trace") {
          inspectedMsgId = id;
          switchInspectorTab("trace");
          renderTrace(msg);
        } else if (act === "edit") {
          document.getElementById("editMsgId").value = msg.id;
          document.getElementById("editMsgInput").value = msg.content;
          document.getElementById("editMsgModal").classList.add("open");
        } else if (act === "delete") {
          await window.MeshEngine.deleteMessage(id);
          window.MeshToast.show("Message deleted across nodes.", "warn");
        }
      });
    });

    const scroll = document.getElementById("messagesScroll");
    scroll.scrollTop = scroll.scrollHeight;

    // Auto-select latest message for trace inspector if none selected
    if (!inspectedMsgId && filtered.length) {
      inspectedMsgId = filtered[filtered.length - 1].id;
    }
    const inspected = state.messages.find((m) => m.id === inspectedMsgId);
    if (inspected) renderTrace(inspected);
  }

  function renderTrace(msg) {
    const el = document.getElementById("traceContent");
    if (!msg) return;
    const totalMs = (msg.trace || []).reduce((s, h) => s + Number(h.ms || 0), 0);
    const hopsHtml = (msg.trace || [])
      .map((h, i) => `
        <div class="card" style="padding:0.65rem 0.75rem;margin-bottom:0.5rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.2rem;">
            <strong style="font-size:0.82rem;">${i + 1}. ${escapeHtml(h.hop)}</strong>
            <span class="badge badge-green">${h.ms} ms</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-secondary);">${escapeHtml(h.detail)}</div>
        </div>
      `)
      .join("");

    el.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.75rem;">
        <span class="badge badge-blue">ID: ${escapeHtml(msg.id)}</span>
        <span class="badge badge-purple">Lamport L=${msg.lamport}</span>
        <span class="badge badge-green">Total: ${totalMs} ms</span>
      </div>
      ${hopsHtml}
    `;
  }

  function renderPeersAndNodes(state) {
    const peers = state.cluster.online_users || [];
    document.getElementById("peerCountBadge").textContent = `${peers.length} online`;
    const peersEl = document.getElementById("onlinePeersList");
    peersEl.innerHTML = "";
    peers.forEach((u) => {
      const row = document.createElement("div");
      row.className = "card";
      row.style.cssText = "padding:0.6rem 0.75rem;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;";
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:0.55rem;min-width:0;">
          <div class="msg-avatar" style="width:30px;height:30px;font-size:0.78rem;background:${escapeHtml(u.color)};">${escapeHtml(u.username[0].toUpperCase())}</div>
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(u.username)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(u.node_id)} • ${escapeHtml(u.status)}</div>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm">DM</button>
      `;
      row.querySelector("button").addEventListener("click", async () => {
        const room = await window.MeshEngine.createRoom(u.username, `Direct message with ${u.username}`, "dm");
        activeRoomId = room.id;
        renderAll(window.MeshEngine.getState());
        window.MeshToast.show(`Opened DM with ${u.username}`, "info");
      });
      peersEl.appendChild(row);
    });

    const nodesEl = document.getElementById("quickNodesList");
    nodesEl.innerHTML = "";
    state.cluster.nodes.forEach((n) => {
      const online = n.status === "online";
      const badgeCls = online ? "badge-green" : n.status === "partitioned" ? "badge-amber" : "badge-red";
      const div = document.createElement("div");
      div.className = "card";
      div.style.padding = "0.7rem 0.8rem";
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.3rem;">
          <strong style="font-size:0.85rem;">${escapeHtml(n.id)}</strong>
          <span class="badge ${badgeCls}">${escapeHtml(n.status)}</span>
        </div>
        <div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:0.5rem;">${escapeHtml(n.region)} • ${n.active_clients} clients • ${n.messages_handled} msgs</div>
        <button type="button" class="btn ${online ? "btn-danger" : "btn-success"} btn-sm" style="width:100%;">${online ? "Simulate Crash (Kill Node)" : "Restore Node Online"}</button>
      `;
      div.querySelector("button").addEventListener("click", async () => {
        await window.MeshEngine.toggleNode(n.id);
        window.MeshToast.show(online ? `${n.id} crashed — automatic client failover triggered!` : `${n.id} restored online!`, online ? "warn" : "success");
      });
      nodesEl.appendChild(div);
    });
  }

  function updateReplyBar() {
    const bar = document.getElementById("replyBar");
    if (replyTarget) {
      bar.style.display = "flex";
      document.getElementById("replyBarText").textContent = `Replying to ${replyTarget.sender}: "${replyTarget.snippet}"`;
    } else {
      bar.style.display = "none";
    }
  }

  function switchInspectorTab(tab) {
    document.querySelectorAll(".inspector-tab").forEach((b) => {
      const active = b.dataset.tab === tab;
      b.className = `btn ${active ? "btn-primary" : "btn-ghost"} btn-sm inspector-tab`;
    });
    ["trace", "peers", "nodes"].forEach((t) => {
      document.getElementById(`tab-${t}`).style.display = t === tab ? "block" : "none";
    });
  }

  function renderAll(state) {
    renderProfileHeader(state);
    renderRooms(state);
    renderMessages(state);
    renderPeersAndNodes(state);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    // Populate emoji grid
    const emojiPop = document.getElementById("emojiPopover");
    EMOJIS.forEach((em) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "emoji-btn";
      b.textContent = em;
      b.addEventListener("click", () => {
        const inp = document.getElementById("chatInput");
        inp.value += em;
        inp.focus();
      });
      emojiPop.appendChild(b);
    });

    document.getElementById("emojiToggleBtn").addEventListener("click", () => {
      emojiPop.classList.toggle("open");
    });

    // Node selector
    document.getElementById("chatNodeSelect").addEventListener("change", (e) => {
      window.MeshEngine.saveProfile({ preferredNode: e.target.value });
      window.MeshToast.show(`Routing preference updated to: ${e.target.value}`, "info");
    });

    // Search
    document.getElementById("chatSearchInput").addEventListener("input", (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderMessages(window.MeshEngine.getState());
    });

    // Pinned drawer toggle
    const pinnedDrawer = document.getElementById("pinnedDrawer");
    document.getElementById("togglePinnedBtn").addEventListener("click", () => {
      pinnedDrawer.style.display = pinnedDrawer.style.display === "none" ? "block" : "none";
    });
    document.getElementById("closePinnedDrawerBtn").addEventListener("click", () => {
      pinnedDrawer.style.display = "none";
    });

    // Simulate Peer
    document.getElementById("simulatePeerBtn").addEventListener("click", async () => {
      try {
        await window.MeshEngine.simulatePeerMessage(activeRoomId);
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      }
    });

    // Export chat transcript
    document.getElementById("exportChatBtn").addEventListener("click", () => {
      const state = window.MeshEngine.getState();
      const msgs = state.messages.filter((m) => m.room_id === activeRoomId);
      const blob = new Blob([JSON.stringify({ room_id: activeRoomId, exported_at: new Date().toISOString(), messages: msgs }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `meshtalk-${activeRoomId}-transcript.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      window.MeshToast.show(`Exported ${msgs.length} messages from ${activeRoomId}.`, "success");
    });

    // Copy trace JSON
    document.getElementById("copyTraceJsonBtn").addEventListener("click", async () => {
      const state = window.MeshEngine.getState();
      const msg = state.messages.find((m) => m.id === inspectedMsgId);
      if (!msg) return;
      try {
        await navigator.clipboard.writeText(JSON.stringify(msg, null, 2));
        window.MeshToast.show("Copied full packet trace JSON to clipboard!", "success");
      } catch (_) {
        window.MeshToast.show("Packet ID: " + msg.id, "info");
      }
    });

    // Inspector tabs
    document.querySelectorAll(".inspector-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchInspectorTab(btn.dataset.tab));
    });

    // Reply cancel & clear draft
    document.getElementById("cancelReplyBtn").addEventListener("click", () => {
      replyTarget = null;
      updateReplyBar();
    });

    document.getElementById("clearDraftBtn").addEventListener("click", () => {
      document.getElementById("chatInput").value = "";
      pendingAttachment = null;
      const tag = document.getElementById("attachmentPreviewTag");
      tag.style.display = "none";
      tag.textContent = "";
      replyTarget = null;
      updateReplyBar();
    });

    // File attachment
    const fileInput = document.getElementById("hiddenFileInput");
    document.getElementById("attachFileBtn").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const f = fileInput.files[0];
      if (!f) return;
      const sizeLabel = f.size > 1024 * 1024 ? `${(f.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`;
      const finish = (dataUrl = null) => {
        pendingAttachment = { name: f.name, type: f.type, sizeLabel, dataUrl };
        const tag = document.getElementById("attachmentPreviewTag");
        tag.textContent = `📎 Ready: ${f.name} (${sizeLabel})`;
        tag.style.display = "inline";
      };
      if (f.type.startsWith("image/") && f.size < 350000) {
        const reader = new FileReader();
        reader.onload = () => finish(reader.result);
        reader.readAsDataURL(f);
      } else {
        finish(null);
      }
    });

    // Typing broadcast
    document.getElementById("chatInput").addEventListener("input", () => {
      window.MeshEngine.sendTyping(activeRoomId);
    });

    // Send message form
    document.getElementById("chatComposerForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = document.getElementById("chatInput");
      const content = inp.value.trim();
      if (!content && !pendingAttachment) return;
      try {
        await window.MeshEngine.sendMessage({
          room_id: activeRoomId,
          content: content || `Shared file: ${pendingAttachment.name}`,
          msg_type: pendingAttachment ? "file" : "text",
          reply_to: replyTarget,
          attachment: pendingAttachment,
        });
        inp.value = "";
        replyTarget = null;
        pendingAttachment = null;
        fileInput.value = "";
        document.getElementById("attachmentPreviewTag").style.display = "none";
        emojiPop.classList.remove("open");
        updateReplyBar();
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      }
    });

    // Create Room / DM Modal
    const roomModal = document.getElementById("createRoomModal");
    const openRoomModal = (type) => {
      document.getElementById("newRoomType").value = type;
      document.getElementById("createRoomTitle").textContent = type === "dm" ? "Start Direct Message" : "Create Distributed Channel";
      document.getElementById("newRoomName").placeholder = type === "dm" ? "e.g. Kiran Patel" : "e.g. devops-alerts";
      roomModal.classList.add("open");
    };
    const closeRoomModal = () => roomModal.classList.remove("open");
    document.getElementById("openNewChannelBtn").addEventListener("click", () => openRoomModal("channel"));
    document.getElementById("openNewDmBtn").addEventListener("click", () => openRoomModal("dm"));
    document.getElementById("closeRoomModalBtn").addEventListener("click", closeRoomModal);
    document.getElementById("cancelRoomModalBtn").addEventListener("click", closeRoomModal);
    roomModal.addEventListener("click", (e) => { if (e.target === roomModal) closeRoomModal(); });
    document.getElementById("createRoomForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const type = document.getElementById("newRoomType").value;
      const name = document.getElementById("newRoomName").value.trim();
      const desc = document.getElementById("newRoomDesc").value.trim();
      const room = await window.MeshEngine.createRoom(name, desc, type);
      activeRoomId = room.id;
      e.target.reset();
      closeRoomModal();
      renderAll(window.MeshEngine.getState());
      window.MeshToast.show(`Created ${room.name} and synced across nodes.`, "success");
    });

    // Code Snippet Modal
    const codeModal = document.getElementById("codeModal");
    const closeCodeModal = () => codeModal.classList.remove("open");
    document.getElementById("codeSnippetBtn").addEventListener("click", () => codeModal.classList.add("open"));
    document.getElementById("closeCodeModalBtn").addEventListener("click", closeCodeModal);
    document.getElementById("cancelCodeModalBtn").addEventListener("click", closeCodeModal);
    codeModal.addEventListener("click", (e) => { if (e.target === codeModal) closeCodeModal(); });
    document.getElementById("codeSnippetForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = document.getElementById("codeSnippetText").value;
      if (!code.trim()) return;
      try {
        await window.MeshEngine.sendMessage({ room_id: activeRoomId, content: code, msg_type: "code", reply_to: replyTarget });
        e.target.reset();
        replyTarget = null;
        updateReplyBar();
        closeCodeModal();
      } catch (err) {
        window.MeshToast.show(err.message, "error");
      }
    });

    // Edit Message Modal
    const editModal = document.getElementById("editMsgModal");
    const closeEditModal = () => editModal.classList.remove("open");
    document.getElementById("closeEditModalBtn").addEventListener("click", closeEditModal);
    document.getElementById("cancelEditModalBtn").addEventListener("click", closeEditModal);
    editModal.addEventListener("click", (e) => { if (e.target === editModal) closeEditModal(); });
    document.getElementById("editMsgForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("editMsgId").value;
      const content = document.getElementById("editMsgInput").value.trim();
      if (!content) return;
      await window.MeshEngine.editMessage(id, content);
      closeEditModal();
      window.MeshToast.show("Message updated across all nodes.", "success");
    });

    // Typing subscription
    window.MeshEngine.onTyping((ev) => {
      if (ev.room_id !== activeRoomId) return;
      const bar = document.getElementById("typingBar");
      bar.textContent = `${ev.username} (${ev.node_id}) is typing...`;
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => { bar.textContent = ""; }, 1800);
    });

    window.MeshEngine.subscribe(renderAll);
    const state = await window.MeshEngine.init();
    renderAll(state);
  });
})();
