# TACO INTEL — Architecture & System Design

## Trump Administration Conflict Operations — Market Signal Dashboard

### Overview

TACO INTEL is a real-time event tracking and market signal dashboard that maps geopolitical events (tariffs, military conflicts) to a proven playbook pattern, generating buy/sell recommendations with Alpaca API market data integration.

**Mode: ALERT + RECOMMENDATION ONLY** — No auto-trading. Dashboard guidance for manual execution.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     TACO INTEL DASHBOARD                    │
│                    (React + Vite Frontend)                  │
│  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌──────────────┐  │
│  │ Playbook │ │  Event   │ │  Market   │ │    Alert     │  │
│  │ Tracker  │ │   Log    │ │  Data     │ │   Center     │  │
│  └──────────┘ └──────────┘ └───────────┘ └──────────────┘  │
└───────────────────────┬─────────────────────────────────────┘
                        │ REST + WebSocket
┌───────────────────────┴─────────────────────────────────────┐
│                    EXPRESS.JS BACKEND                        │
│  ┌──────────────┐ ┌────────────┐ ┌────────────────────────┐ │
│  │ Event Ingest │ │ Classifier │ │ Recommendation Engine  │ │
│  │   Service    │ │  (NLP/     │ │ (Playbook Step →       │ │
│  │              │ │   Rules)   │ │  Buy/Sell Signal)      │ │
│  └──────┬───────┘ └────────────┘ └────────────────────────┘ │
│         │                                                    │
│  ┌──────┴────────────────────────────────────────────────┐  │
│  │               DATA SOURCE ADAPTERS                     │  │
│  │  ┌─────────┐ ┌──────┐ ┌────────┐ ┌────────┐ ┌──────┐ │  │
│  │  │ X/Twitter│ │ RSS  │ │ Manual │ │ Alpaca │ │Webhk │ │  │
│  │  │  API v2  │ │Feeds │ │ Input  │ │  API   │ │      │ │  │
│  │  └─────────┘ └──────┘ └────────┘ └────────┘ └──────┘ │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │                   SQLite / JSON Store                   │  │
│  │  events.db  │  state.json  │  alerts.json              │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

---

## Core Components

### 1. Event Ingestion Service (`/server/services/eventIngest.js`)

Polls and receives events from multiple sources:

| Source | Method | What to Watch |
|--------|--------|---------------|
| **X/Twitter API v2** | Filtered Stream / Search | `@realDonaldTrump`, `@POTUS`, `@SecBessent`, `@HowardLutnick`, keywords: tariff, deal, trade, negotiation, strike, military |
| **Truth Social** | RSS proxy (`truthsocial.com/users/realDonaldTrump/feed`) | All posts from Trump's Truth Social |
| **Reuters/Bloomberg RSS** | RSS polling (every 60s) | Trade policy, tariffs, military, geopolitical |
| **Manual Input** | Dashboard form | User-entered events with step classification |
| **Alpaca News API** | REST polling | Market-moving news via Alpaca's built-in news endpoint |

### 2. Event Classifier (`/server/services/classifier.js`)

Rules-based + keyword matching engine that maps incoming events to playbook steps:

```
TARIFF PLAYBOOK TRIGGERS:
  Step 1: "considering", "looking at", "maybe", "could" + tariff/trade
  Step 2: "announce", "%+ tariff", "effective immediately"
  Step 3: "rally", "bounce", "recovery" + fails/fades
  Step 4: Friday after 4PM ET + tariff escalation
  Step 5: [Country] + "retaliate", "counter", "respond"
  Step 6: "working on", "talks", "solution", "progress"
  Step 7: Futures gap up + momentum fade
  Step 8: Bessent + TV appearance + "constructive"
  Step 9: "framework", "timeline", "progress", "close to"
  Step 10: "deal", "agreement", "historic"
  Step 11: Cycle reset detected

CONFLICT PLAYBOOK TRIGGERS:
  Step 1: "considering", "unnamed officials", "reports suggest"
  Step 2: "military assets", "deployed", direct threat language
  Step 3: Friday night + strike/sanctions/military action
  Step 4: Monday-Tuesday market panic, VIX spike
  Step 5: "forever", "unlimited", extreme rhetoric
  Step 6: Third dip, structural repositioning
  Step 7: "ending soon", "talks", "secret negotiations"
  Step 8: "ceasefire", "framework", "concessions"
  Step 9: Deal announced
  Step 10: Market repricing complete
```

### 3. Recommendation Engine (`/server/services/recommendations.js`)

Converts current playbook step into actionable signals:

```javascript
// Output format per step:
{
  step: 6,
  playbook: "CONFLICT",
  signal: "MAXIMUM OPPORTUNITY",
  recommendations: [
    { action: "BUY", asset: "SPY", conviction: "HIGH", size: "AGGRESSIVE" },
    { action: "BUY", asset: "QQQ", conviction: "HIGH", size: "AGGRESSIVE" },
    { action: "SELL", asset: "USO", conviction: "MEDIUM", size: "SCALE OUT" },
    { action: "SELL", asset: "VXX", conviction: "HIGH", size: "FULL" },
  ],
  alerts: [
    "Structural low likely forming — third dip pattern",
    "Hedge fund shorts at extreme — reversal imminent",
  ]
}
```

### 4. Alpaca API Integration (`/server/services/alpaca.js`)

**Free Tier Capabilities:**
- Real-time market data (IEX for free, SIP for paid)
- Account info, positions, orders
- News API (built-in)
- Paper trading (simulated orders for testing)

**Used for:**
- Live price data for SPY, QQQ, VIX, GLD, USO, XLE, sector ETFs
- Portfolio snapshot (if user links paper account)
- Price alerts when targets hit
- News feed as supplementary event source

### 5. Alert System (`/server/services/alerts.js`)

Notification channels:
- **Dashboard toast notifications** (WebSocket push)
- **Browser notifications** (Web Notification API)
- **Optional: Discord/Telegram webhook** (future)

Alert triggers:
- Playbook step change detected
- New event classified at current or next step
- Price target hit on watched assets
- VIX crossing threshold levels (20, 25, 30, 35)
- Friday after-hours activity detected (heightened monitoring)

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend | React + Vite | Fast dev, existing JSX works as-is |
| Styling | Inline styles (existing) | Already styled, no framework needed |
| Backend | Express.js | Simple REST + WebSocket server |
| Real-time | Socket.io | Push alerts to dashboard |
| Database | SQLite (better-sqlite3) | Zero-config, file-based, perfect for single user |
| Scheduling | node-cron | Poll RSS/Twitter on intervals |
| HTTP Client | axios | API calls to Alpaca, Twitter, RSS |
| RSS Parsing | rss-parser | Parse Reuters/Bloomberg feeds |
| Twitter | twitter-api-v2 | Official X API client |
| Alpaca | @alpacahq/alpaca-trade-api | Official Alpaca SDK |

---

## Project Structure

```
TACO APP/
├── package.json
├── vite.config.js
├── .env                          # API keys (gitignored)
├── .env.example                  # Template
│
├── server/
│   ├── index.js                  # Express + Socket.io server
│   ├── db.js                     # SQLite setup
│   ├── routes/
│   │   ├── events.js             # CRUD for events
│   │   ├── playbook.js           # Step state management
│   │   ├── market.js             # Alpaca market data proxy
│   │   └── alerts.js             # Alert management
│   ├── services/
│   │   ├── eventIngest.js        # Multi-source event polling
│   │   ├── classifier.js         # Event → playbook step mapping
│   │   ├── recommendations.js    # Step → buy/sell signals
│   │   ├── alpaca.js             # Alpaca API wrapper
│   │   ├── twitter.js            # X/Twitter stream
│   │   ├── rss.js                # RSS feed polling
│   │   └── alerts.js             # Alert dispatch
│   └── data/
│       ├── tariff-playbook.json  # Playbook data (extracted from JSX)
│       └── conflict-playbook.json
│
├── src/
│   ├── main.jsx                  # Vite entry
│   ├── App.jsx                   # Router
│   ├── components/
│   │   ├── TACODashboard.jsx     # Main dashboard (from existing file)
│   │   ├── MarketPanel.jsx       # Live Alpaca price data
│   │   ├── AlertCenter.jsx       # Notification feed
│   │   ├── EventInput.jsx        # Manual event form (extracted)
│   │   └── RecommendationCard.jsx # Buy/sell signal display
│   ├── hooks/
│   │   ├── useSocket.js          # WebSocket connection
│   │   ├── useAlpaca.js          # Market data hook
│   │   └── usePlaybook.js        # Playbook state management
│   └── utils/
│       └── constants.js          # Playbook data, colors, etc.
│
└── taco-dashboard.jsx            # Original reference file
```

---

## API Endpoints

```
GET    /api/events              # List all events (with filters)
POST   /api/events              # Add manual event
DELETE /api/events/:id          # Remove event

GET    /api/playbook/state      # Current step for both playbooks
PUT    /api/playbook/state      # Update current step
GET    /api/playbook/recommend  # Get current recommendations

GET    /api/market/quotes       # Live quotes from Alpaca
GET    /api/market/positions    # Paper account positions
GET    /api/market/news         # Alpaca news feed

GET    /api/alerts              # Recent alerts
PUT    /api/alerts/:id/dismiss  # Dismiss alert

WS     /socket                  # Real-time event + alert push
```

---

## Data Flow

```
1. EVENT ARRIVES (Twitter/RSS/Manual/Alpaca News)
       │
2. CLASSIFIER analyzes text
       │
3. Maps to PLAYBOOK STEP (tariff or conflict)
       │
4. RECOMMENDATION ENGINE generates signals
       │
5. ALERT SERVICE checks thresholds
       │
6. Push via WEBSOCKET to dashboard
       │
7. Dashboard updates:
   - Current step indicator
   - Event log entry
   - Recommendation panel
   - Market data context
   - Toast notification
```

---

## Setup & Configuration

### Required API Keys

```env
# Alpaca (free tier — paper trading)
ALPACA_API_KEY=your_key
ALPACA_SECRET_KEY=your_secret
ALPACA_PAPER=true

# X/Twitter API v2 (Basic tier — $100/mo for filtered stream)
# OR use free tier with search endpoint (limited)
TWITTER_BEARER_TOKEN=your_token

# Optional
DISCORD_WEBHOOK_URL=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
```

### Twitter/X API Notes

- **Free tier**: 1 app, read-only, 1500 tweets/month via search. Enough for monitoring key accounts.
- **Basic tier** ($100/mo): Filtered stream (real-time), 10K tweets/month. Ideal for live monitoring.
- **Alternative**: Use RSS bridges like `nitter` instances or `rss.app` to convert Twitter feeds to RSS (free, but less reliable).

---

## Key Design Decisions

1. **Alert-only mode**: No auto-trading. The playbook is a guide, not an algorithm. Human judgment required.
2. **SQLite over Postgres**: Single user, local app. No need for a database server.
3. **Rules-based classifier over ML**: The playbook steps have very specific language patterns. Rules are more predictable and debuggable than ML for this use case.
4. **Dual playbook tracking**: Tariff and Conflict cycles can run simultaneously. Each has independent step state.
5. **Friday night monitoring**: Heightened poll frequency Friday 3PM–Sunday 6PM ET (the "signature move" window).
