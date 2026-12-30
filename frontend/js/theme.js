/**
 * MeshTalk Theme Engine (Light Theme Default), Toast Notifications, Audio Cue & Mobile Nav
 */
(function () {
  const THEME_KEY = "meshtalk_theme";
  const PREFS_KEY = "meshtalk_prefs";

  function getSavedTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    // Light theme is strictly the default unless user explicitly switched to dark
    return saved === "dark" ? "dark" : "light";
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);

    const btn = document.getElementById("themeToggle");
    if (btn) {
      btn.innerHTML = resolved === "dark" ? "☀️ <span>Light</span>" : "🌙 <span>Dark</span>";
      btn.setAttribute("aria-label", resolved === "dark" ? "Switch to light mode" : "Switch to dark mode");
    }

    const settingsSelect = document.getElementById("prefThemeSelect");
    if (settingsSelect) settingsSelect.value = resolved;

    window.dispatchEvent(new CustomEvent("meshtalk:themechange", { detail: { theme: resolved } }));
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  function applyDensity() {
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      document.body.classList.toggle("density-compact", prefs.density === "compact");
    } catch (_) {}
  }

  // Toast Manager
  function ensureToastContainer() {
    let el = document.getElementById("toastContainer");
    if (!el) {
      el = document.createElement("div");
      el.id = "toastContainer";
      el.className = "toast-container";
      document.body.appendChild(el);
    }
    return el;
  }

  window.MeshToast = {
    show(message, type = "info") {
      const container = ensureToastContainer();
      const toast = document.createElement("div");
      toast.className = `toast ${type}`;
      toast.textContent = message;
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        toast.style.transition = "all 180ms ease";
        setTimeout(() => toast.remove(), 200);
      }, 3200);
    },
  };

  // Subtle Web Audio chime for incoming messages (when enabled in settings)
  window.MeshAudio = {
    playPing() {
      try {
        const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{"sound":true}');
        if (prefs.sound === false) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } catch (_) {}
    },
  };

  window.MeshTheme = { getSavedTheme, applyTheme, toggleTheme, applyDensity };

  // Apply light theme immediately before paint
  document.documentElement.setAttribute("data-theme", getSavedTheme());

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(getSavedTheme());
    applyDensity();

    const toggleBtn = document.getElementById("themeToggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", toggleTheme);
    }

    const mobileBtn = document.getElementById("mobileMenuBtn");
    const navLinks = document.getElementById("navLinks");
    if (mobileBtn && navLinks) {
      mobileBtn.addEventListener("click", () => {
        navLinks.classList.toggle("open");
      });
    }
  });
})();
