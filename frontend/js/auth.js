<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign Up &amp; Sign In — MeshTalk</title>
  <link rel="stylesheet" href="css/styles.css" />
</head>
<body>
  <header class="navbar">
    <div class="navbar-inner">
      <a href="index.html" class="brand">
        <span class="brand-mark">MT</span>
        <span>MeshTalk</span>
      </a>
      <nav class="nav-links" id="navLinks">
        <a href="index.html">Home</a>
        <a href="chat.html">Live Chat</a>
        <a href="cluster.html">Cluster Monitor</a>
        <a href="architecture.html">Architecture Lab</a>
        <a href="settings.html">Settings &amp; Docs</a>
        <a href="auth.html" class="active">Account</a>
      </nav>
      <div class="nav-actions">
        <a href="cluster.html" class="status-pill" id="globalClusterStatus" title="View live cluster health">
          <span class="status-dot"></span><span>3/3 Nodes • Ready</span>
        </a>
        <button type="button" class="theme-toggle-btn" id="themeToggle" aria-label="Toggle theme">🌙 <span>Dark</span></button>
        <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Toggle navigation menu">☰</button>
      </div>
    </div>
  </header>

  <main class="container" style="max-width:560px;padding-top:2.5rem;padding-bottom:3rem;">
    <div style="text-align:center;margin-bottom:1.5rem;">
      <span class="section-eyebrow">Distributed Identity &amp; Access</span>
      <h1 class="section-title" style="margin-bottom:0.4rem;">Join the MeshTalk Cluster</h1>
      <p class="section-subtitle" style="font-size:0.95rem;">
        Register a client account or sign in to sync your identity across regional Chat Server Nodes.
      </p>
    </div>

    <!-- Active Session Banner (visible when already authenticated) -->
    <section class="card" id="activeSessionBanner" style="display:none;margin-bottom:1.25rem;border-color:var(--success);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:0.7rem;">
          <div class="msg-avatar" id="sessionAvatar" style="background:#2563eb;">A</div>
          <div>
            <div style="font-weight:700;font-size:0.95rem;" id="sessionUsername">Signed in</div>
            <div style="font-size:0.8rem;color:var(--text-secondary);" id="sessionMeta">Active session</div>
          </div>
        </div>
        <div style="display:flex;gap:0.45rem;">
          <a href="chat.html" class="btn btn-primary btn-sm">Open Live Chat</a>
          <button type="button" class="btn btn-secondary btn-sm" id="logoutBtn">Sign Out</button>
        </div>
      </div>
    </section>

    <!-- Main Auth Card -->
    <section class="card" style="padding:1.65rem;">
      <!-- Mode Switcher Tabs -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin-bottom:1.35rem;background:var(--bg-subtle);padding:0.3rem;border-radius:var(--radius-sm);">
        <button type="button" class="btn btn-primary btn-sm" id="tabRegisterBtn">Create Account</button>
        <button type="button" class="btn btn-ghost btn-sm" id="tabLoginBtn">Sign In</button>
      </div>

      <!-- Inline Alert Box -->
      <div id="authErrorBox" style="display:none;padding:0.65rem 0.85rem;border-radius:var(--radius-sm);background:var(--danger-soft);color:var(--danger);font-size:0.85rem;font-weight:600;margin-bottom:1rem;"></div>

      <!-- Registration Form -->
      <form id="registerForm" style="display:flex;flex-direction:column;gap:0.9rem;">
        <div>
          <label for="regUsername" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Display Name / Username</label>
          <input type="text" id="regUsername" class="input-field" placeholder="e.g. Bhuvanesh Gadi" minlength="3" maxlength="32" required autocomplete="username" />
        </div>

        <div>
          <label for="regEmail" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Email Address</label>
          <input type="email" id="regEmail" class="input-field" placeholder="you@example.com" required autocomplete="email" />
        </div>

        <div class="grid-2" style="gap:0.75rem;">
          <div>
            <label for="regRole" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Role</label>
            <input type="text" id="regRole" class="input-field" placeholder="e.g. Backend Engineer" maxlength="48" />
          </div>
          <div>
            <label for="regNode" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Preferred Node</label>
            <select id="regNode" class="select-field">
              <option value="auto">Auto (Load Balancer)</option>
              <option value="node-us-east">node-us-east (US)</option>
              <option value="node-eu-west">node-eu-west (EU)</option>
              <option value="node-ap-south">node-ap-south (AP)</option>
            </select>
          </div>
        </div>

        <div>
          <label for="regPassword" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Password</label>
          <div style="display:flex;gap:0.45rem;">
            <input type="password" id="regPassword" class="input-field" placeholder="At least 6 characters" minlength="6" maxlength="128" required autocomplete="new-password" />
            <button type="button" class="btn btn-secondary btn-sm" id="toggleRegPwdBtn" aria-label="Show or hide password">Show</button>
          </div>
        </div>

        <div>
          <label for="regConfirmPassword" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Confirm Password</label>
          <input type="password" id="regConfirmPassword" class="input-field" placeholder="Re-enter your password" minlength="6" maxlength="128" required autocomplete="new-password" />
        </div>

        <div>
          <span style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.35rem;">Avatar Color</span>
          <div id="regColorSwatches" style="display:flex;gap:0.5rem;"></div>
        </div>

        <button type="submit" class="btn btn-primary" id="registerSubmitBtn" style="width:100%;margin-top:0.25rem;">
          Create Account &amp; Enter Chat
        </button>

        <div style="text-align:center;font-size:0.84rem;color:var(--text-secondary);">
          Already registered?
          <button type="button" class="btn btn-ghost btn-sm" id="switchToLoginBtn" style="padding:0.15rem 0.4rem;color:var(--accent);">Sign In</button>
        </div>
      </form>

      <!-- Sign In Form -->
      <form id="loginForm" style="display:none;flex-direction:column;gap:0.95rem;">
        <div>
          <label for="loginIdentifier" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Email or Username</label>
          <input type="text" id="loginIdentifier" class="input-field" placeholder="Enter your email or username" required autocomplete="username" />
        </div>

        <div>
          <label for="loginPassword" style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:0.28rem;">Password</label>
          <div style="display:flex;gap:0.45rem;">
            <input type="password" id="loginPassword" class="input-field" placeholder="Enter your password" required autocomplete="current-password" />
            <button type="button" class="btn btn-secondary btn-sm" id="toggleLoginPwdBtn" aria-label="Show or hide password">Show</button>
          </div>
        </div>

        <button type="submit" class="btn btn-primary" id="loginSubmitBtn" style="width:100%;margin-top:0.25rem;">
          Sign In to Cluster
        </button>

        <div style="text-align:center;font-size:0.84rem;color:var(--text-secondary);">
          New to MeshTalk?
          <button type="button" class="btn btn-ghost btn-sm" id="switchToRegisterBtn" style="padding:0.15rem 0.4rem;color:var(--accent);">Create an Account</button>
        </div>
      </form>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <div>
        <strong>MeshTalk</strong> — Distributed Client-Server Chat Platform &amp; Architecture Lab.
      </div>
      <div class="footer-links">
        <a href="index.html">Home</a>
        <a href="chat.html">Live Chat</a>
        <a href="cluster.html">Cluster Monitor</a>
        <a href="architecture.html">Architecture Lab</a>
        <a href="settings.html">Settings &amp; Docs</a>
      </div>
    </div>
  </footer>

  <script src="js/theme.js"></script>
  <script src="js/cluster-engine.js"></script>
  <script src="js/auth.js"></script>
</body>
</html>
