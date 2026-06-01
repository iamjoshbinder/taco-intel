import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cron from "node-cron";
import cors from "cors";

import "./db.js"; // init database
import { initAlpaca } from "./services/alpaca.js";
import { initTwitter } from "./services/twitter.js";
import marketData from "./services/marketData.js";
import { pollAllSources } from "./services/eventIngest.js";
import { checkFridayAlert, checkVixAlert } from "./services/alerts.js";

import eventsRouter from "./routes/events.js";
import playbookRouter from "./routes/playbook.js";
import marketRouter from "./routes/market.js";
import alertsRouter from "./routes/alerts.js";

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.set("io", io);

// Routes
app.use("/api/events", eventsRouter);
app.use("/api/playbook", playbookRouter);
app.use("/api/market", marketRouter);
app.use("/api/alerts", alertsRouter);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    sources: {
      finnhub: !!process.env.FINNHUB_API_KEY,
      alpaca: !!process.env.ALPACA_API_KEY,
      twitter: !!process.env.TWITTER_BEARER_TOKEN,
      yahoo: true, // always available
      rss: true,
    },
  });
});

// WebSocket
io.on("connection", (socket) => {
  console.log("[WS] Client connected:", socket.id);

  // Send current market snapshot on connect
  const quotes = marketData.getAllQuotes();
  if (quotes.length > 0) {
    socket.emit("marketSnapshot", quotes);
  }

  socket.on("disconnect", () => console.log("[WS] Client disconnected:", socket.id));
});

// ─── Initialize Services ──────────────────────────────────────────

initAlpaca();
initTwitter();

// Initialize unified market data (Finnhub WS + Yahoo polling)
marketData.init().then(() => {
  console.log("[Boot] Market data service ready");

  // Forward real-time quotes to all connected clients
  marketData.on("quote", (quote) => {
    io.emit("quote", quote);
  });

  // Forward VIX updates + check thresholds
  marketData.on("vix", (vixData) => {
    io.emit("vix", vixData);
    const vixAlert = checkVixAlert(vixData.price);
    if (vixAlert) {
      io.emit("newAlert", vixAlert);
    }
  });
}).catch((err) => {
  console.error("[Boot] Market data init error:", err.message);
});

// ─── Scheduled Polling ────────────────────────────────────────────

// Poll news sources every 2 minutes
cron.schedule("*/2 * * * *", async () => {
  try {
    const newEvents = await pollAllSources();
    if (newEvents.length > 0) {
      console.log(`[Cron] Found ${newEvents.length} new events`);
      for (const { event, alert } of newEvents) {
        io.emit("newEvent", event);
        if (alert) io.emit("newAlert", alert);
      }
    }
  } catch (err) {
    console.error("[Cron] Poll error:", err.message);
  }
});

// Friday evening heightened monitoring — every 15 minutes on Fridays
cron.schedule("*/15 * * * 5", () => {
  const alert = checkFridayAlert();
  if (alert) io.emit("newAlert", alert);
});

// Heightened polling on weekends (every 60 seconds) — the "signature move" window
cron.schedule("* * * * 0,6", async () => {
  try {
    const newEvents = await pollAllSources();
    for (const { event, alert } of newEvents) {
      io.emit("newEvent", event);
      if (alert) io.emit("newAlert", alert);
    }
  } catch {
    // silent on weekends — high frequency
  }
});

// ─── Graceful shutdown ────────────────────────────────────────────

process.on("SIGINT", () => {
  console.log("\n[Shutdown] Cleaning up...");
  marketData.shutdown();
  server.close();
  process.exit(0);
});

// Start
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║           TACO INTEL SERVER v2.0                 ║
║           Port: ${PORT}                             ║
║           Mode: ALERT + RECOMMENDATION           ║
║           Auto-Trade: DISABLED                    ║
║                                                  ║
║  Data Sources:                                   ║
║    Finnhub WS .... real-time equities            ║
║    Yahoo Finance . VIX, futures, macro           ║
║    Finnhub News .. headlines + sentiment         ║
║    RSS Feeds ..... Reuters, CNBC                 ║
║    Alpaca ........ backup + paper account         ║
║    Twitter/X ..... key account monitoring         ║
╚══════════════════════════════════════════════════╝
  `);
});
