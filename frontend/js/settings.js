/**
 * MeshTalk Settings & Documentation Controller
 */
(function () {
  const COLORS = ["#2563eb", "#059669", "#7c3aed", "#d97706", "#dc2626", "#0891b2"];
  let selectedColor = "#2563eb";

  function renderSwatches() {
    const wrap = document.getElementById("colorSwatches");
    wrap.innerHTML = "";
    COLORS.forEach((col) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", `Select color ${col}`);
      btn.style.cssText = `width:32px;height:32px;border-radius:50%;background:${col};border:3px solid ${col === selectedColor ? "var(--text-primary)" : "transparent"};cursor:pointer;`;
      btn.addEventListener("click", () => {
        selectedColor = col;
        renderSwatches();
      });
      wrap.appendChild(btn);
    });
  }

  function renderConnectionInfo(state) {
    const badge = document.getElementById("connModeBadge");
    const desc = document.getElementById("connModeDesc");
    if (state.mode === "python-cluster") {
      badge.textContent = "Live Python WS Cluster";
      badge.className = "badge badge-green";
      desc.textContent = "Connected to the live Python asyncio multi-node WebSocket + SQLite backend.";
    } else {
      badge.textContent = "Local Multi-Tab Mesh";
      badge.className = "badge badge-blue";
      desc.textContent = "Running in browser-native Local Distributed Engine (multi-tab BroadcastChannel sync active). Start `python3 run.py` to switch to live backend.";
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const profile = window.MeshEngine.getProfile();
    const prefs = window.MeshEngine.getPreferences();

    document.getElementById("profUsername").value = profile.username;
    document.getElementById("profRole").value = profile.role || "";
    document.getElementById("profStatus").value = profile.status || "online";
    document.getElementById("profNode").value = profile.preferredNode || "auto";
    selectedColor = profile.color || "#2563eb";
    renderSwatches();

    document.getElementById("prefThemeSelect").value = window.MeshTheme.getSavedTheme();
    document.getElementById("prefDensity").value = prefs.density || "comfortable";
    document.getElementById("prefSound").checked = prefs.sound !== false;
    document.getElementById("prefBadges").checked = prefs.showBadges !== false;
    document.getElementById("apiBaseInput").value = prefs.apiBase || "";

    document.getElementById("profileForm").addEventListener("submit", (e) => {
      e.preventDefault();
      window.MeshEngine.saveProfile({
        username: document.getElementById("profUsername").value.trim() || "Architect",
        role: document.getElementById("profRole").value.trim(),
        status: document.getElementById("profStatus").value,
        preferredNode: document.getElementById("profNode").value,
        color: selectedColor,
      });
      window.MeshToast.show("Client profile saved and synced to Live Chat!", "success");
    });

    document.getElementById("prefThemeSelect").addEventListener("change", (e) => {
      window.MeshTheme.applyTheme(e.target.value);
    });

    document.getElementById("prefsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      window.MeshTheme.applyTheme(document.getElementById("prefThemeSelect").value);
      window.MeshEngine.savePreferences({
        density: document.getElementById("prefDensity").value,
        sound: document.getElementById("prefSound").checked,
        showBadges: document.getElementById("prefBadges").checked,
      });
      window.MeshToast.show("Appearance & UX preferences saved!", "success");
    });

    document.getElementById("testSoundBtn").addEventListener("click", () => {
      window.MeshAudio.playPing();
      window.MeshToast.show("Played notification chime.", "info");
    });

    document.getElementById("testConnBtn").addEventListener("click", async () => {
      const apiBase = document.getElementById("apiBaseInput").value.trim();
      window.MeshEngine.savePreferences({ apiBase });
      const ok = await window.MeshEngine.testBackendConnection(false);
      if (ok) {
        window.MeshEngine.mode = "python-cluster";
        await window.MeshEngine._fetchBootstrap();
        renderConnectionInfo(window.MeshEngine.getState());
        window.MeshToast.show("Connected to Python Distributed Cluster backend!", "success");
      }
    });

    document.getElementById("exportSnapshotBtn").addEventListener("click", () => {
      const snapshot = {
        exported_at: new Date().toISOString(),
        profile: window.MeshEngine.getProfile(),
        state: window.MeshEngine.getState(),
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "meshtalk-cluster-snapshot.json";
      a.click();
      URL.revokeObjectURL(a.href);
      window.MeshToast.show("Full cluster snapshot exported!", "success");
    });

    // Reset modal
    const modal = document.getElementById("resetModal");
    const closeModal = () => modal.classList.remove("open");
    document.getElementById("openResetModalBtn").addEventListener("click", () => modal.classList.add("open"));
    document.getElementById("closeResetModalBtn").addEventListener("click", closeModal);
    document.getElementById("cancelResetBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
    document.getElementById("confirmResetBtn").addEventListener("click", async () => {
      await window.MeshEngine.resetDemoData();
      closeModal();
      window.MeshToast.show("All demo rooms, messages, and nodes restored to clean defaults!", "success");
    });

    document.getElementById("copyRunCmdBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById("runCmdBlock").textContent);
        window.MeshToast.show("Commands copied to clipboard!", "success");
      } catch (_) {
        window.MeshToast.show("Ready to copy from code block.", "info");
      }
    });

    const state = await window.MeshEngine.init();
    renderConnectionInfo(state);
  });
})();
