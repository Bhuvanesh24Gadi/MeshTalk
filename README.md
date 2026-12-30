# MeshTalk — Distributed Client-Server Chat Platform

A complete, full-stack web platform centered on **"Design a Distributed Chat Application Using Client-Server Architecture."**

## Key Highlights
- **Light Theme Default + Seamless Dark Mode Toggle** across all 5 pages (`data-theme="light"` default, persisted on user toggle).
- **Zero-Dependency Python Distributed Backend** (`python3 run.py`): Asyncio HTTP + RFC 6455 WebSocket Gateway, L7 Load Balancer (Round Robin, Least Connections, Consistent Hashing), 3 Regional Chat Server Nodes (`node-us-east`, `node-eu-west`, `node-ap-south`), Pub/Sub Message Broker with Lamport Logical Clocks, and SQLite replicated persistence.
- **Dual-Mode Seamless Operation**: Connects automatically to the live Python WebSocket cluster when running `python3 run.py`, OR works immediately if opened directly in a browser via `frontend/index.html` using a built-in Local Distributed Engine with real cross-tab `BroadcastChannel` synchronization.
- **Every Page & Button 100% Functional**:
  1. `frontend/index.html` — Home Page with custom architecture illustrations, live cluster stats, interactive 5-step message lifecycle walkthrough, FAQ accordion, and feedback modal.
  2. `frontend/chat.html` — Live Distributed Chat Workspace with channels, DMs, server node pinning, Lamport clock & origin node badges, threaded replies, emoji picker, reactions, code snippets, file/image attachments, search, pinned drawer, message editing/deleting, peer simulation, transcript export, and live Distributed Hop Trace Inspector.
  3. `frontend/cluster.html` — Cluster Monitor & Chaos Engineering Control Room with animated HTML5 Canvas topology visualizer, live node crash/failover toggles, Load Balancer algorithm switcher, latency/packet-loss sliders, split-brain partition simulator, stress-test burst generator, load distribution chart, and filterable event log terminal.
  4. `frontend/architecture.html` — Architecture Blueprint & Protocol Lab with 6-layer component explorer, animated cross-node sequence simulator, CAP & protocol trade-off calculator, live JSON wire-packet builder/injector, and interactive 5-question design quiz.
  5. `frontend/settings.html` — Profile manager, theme/density/sound settings, connection tester, full cluster snapshot export, demo data reset, and API reference.

## Quickstart

### Option 1: Run the Full Python Multi-Node Distributed Server (Recommended)
```bash
python3 run.py --host 127.0.0.1 --port 8080
```
Then open **http://127.0.0.1:8080** in two browser tabs to test live cross-client distributed messaging!

### Option 2: Run Standalone in Any Browser
Simply open `frontend/index.html` in Chrome, Firefox, or Edge. Open a second tab to test real-time cross-tab distributed syncing immediately.

### Run Automated Tests
```bash
python3 -m unittest discover -s tests -v
```

## Project Structure
```text
meshtalk-distributed-chat/
├── run.py
├── README.md
├── backend/
│   ├── __init__.py
│   ├── protocol.py         # Lamport clock, message schema & RFC 6455 WebSocket framing
│   ├── storage.py          # SQLite replicated persistence store
│   ├── chat_node.py        # Regional Chat Server Node implementation
│   ├── load_balancer.py    # Round Robin, Least Connections & Consistent Hashing
│   ├── broker.py           # Pub/Sub Broker, failover & chaos engine
│   └── server.py           # Async HTTP static + REST API + WebSocket Gateway
├── frontend/
│   ├── index.html          # Home Page
│   ├── chat.html           # Live Distributed Chat Workspace
│   ├── cluster.html        # Cluster Monitor & Chaos Control Room
│   ├── architecture.html   # Architecture Blueprint & Protocol Lab
│   ├── settings.html       # Settings & Documentation Center
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── theme.js
│   │   ├── cluster-engine.js
│   │   ├── home.js
│   │   ├── chat.js
│   │   ├── cluster.js
│   │   ├── architecture.js
│   │   └── settings.js
│   └── assets/images/
│       ├── hero-architecture.svg
│       ├── usecase-team-chat.svg
│       ├── usecase-failover.svg
│       ├── usecase-global-scale.svg
│       └── usecase-education.svg
└── tests/
    └── test_cluster.py
```
