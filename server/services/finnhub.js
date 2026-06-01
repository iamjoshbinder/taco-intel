import WebSocket from "ws";
import axios from "axios";
import EventEmitter from "events";

const BASE_URL = "https://finnhub.io/api/v1";

class FinnhubService extends EventEmitter {
  constructor() {
    super();
    this.apiKey = null;
    this.ws = null;
    this.quotes = new Map(); // symbol → { price, timestamp, change, percentChange }
    this.previousClose = new Map(); // symbol → previous close for change calc
    this.reconnectTimer = null;
    this.subscribedSymbols = [];
  }

  init() {
    this.apiKey = process.env.FINNHUB_API_KEY;
    if (!this.apiKey) {
      console.warn("[Finnhub] No API key — running in offline mode");
      return false;
    }
    console.log("[Finnhub] Initialized");
    return true;
  }

  // ─── WebSocket: Real-time quotes ──────────────────────────────────

  connectWebSocket(symbols = ["SPY", "QQQ", "GLD", "USO", "XLE", "LMT", "RTX"]) {
    if (!this.apiKey) return;
    this.subscribedSymbols = symbols;

    // Fetch previous close for change calculation before connecting
    this._fetchPreviousCloses(symbols);

    const url = `wss://ws.finnhub.io?token=${this.apiKey}`;
    this.ws = new WebSocket(url);

    this.ws.on("open", () => {
      console.log("[Finnhub WS] Connected — subscribing to", symbols.join(", "));
      for (const symbol of symbols) {
        this.ws.send(JSON.stringify({ type: "subscribe", symbol }));
      }
    });

    this.ws.on("message", (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        if (data.type === "trade" && data.data) {
          for (const trade of data.data) {
            const symbol = trade.s;
            const price = trade.p;
            const prevClose = this.previousClose.get(symbol);
            const change = prevClose ? price - prevClose : 0;
            const percentChange = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;

            this.quotes.set(symbol, {
              symbol,
              price,
              change: parseFloat(change.toFixed(2)),
              percentChange: parseFloat(percentChange.toFixed(2)),
              volume: trade.v,
              timestamp: new Date(trade.t).toISOString(),
              source: "finnhub-ws",
            });

            this.emit("quote", this.quotes.get(symbol));
          }
        }
      } catch (err) {
        // Ignore parse errors from ping/pong
      }
    });

    this.ws.on("close", () => {
      console.log("[Finnhub WS] Disconnected — reconnecting in 5s");
      this.reconnectTimer = setTimeout(() => this.connectWebSocket(symbols), 5000);
    });

    this.ws.on("error", (err) => {
      console.error("[Finnhub WS] Error:", err.message);
    });
  }

  async _fetchPreviousCloses(symbols) {
    for (const symbol of symbols) {
      try {
        const res = await axios.get(`${BASE_URL}/quote`, {
          params: { symbol, token: this.apiKey },
        });
        if (res.data && res.data.pc) {
          this.previousClose.set(symbol, res.data.pc);
          // Also seed initial quote data
          this.quotes.set(symbol, {
            symbol,
            price: res.data.c,
            change: parseFloat((res.data.c - res.data.pc).toFixed(2)),
            percentChange: parseFloat((((res.data.c - res.data.pc) / res.data.pc) * 100).toFixed(2)),
            high: res.data.h,
            low: res.data.l,
            open: res.data.o,
            previousClose: res.data.pc,
            timestamp: new Date().toISOString(),
            source: "finnhub-rest",
          });
        }
      } catch (err) {
        console.error(`[Finnhub] Failed to fetch previous close for ${symbol}:`, err.message);
      }
    }
  }

  disconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      for (const symbol of this.subscribedSymbols) {
        try { this.ws.send(JSON.stringify({ type: "unsubscribe", symbol })); } catch {}
      }
      this.ws.close();
    }
  }

  getQuotes() {
    return [...this.quotes.values()];
  }

  getQuote(symbol) {
    return this.quotes.get(symbol) || null;
  }

  // ─── REST: Quote snapshot (for symbols not on WebSocket) ──────────

  async fetchQuote(symbol) {
    if (!this.apiKey) return null;
    try {
      const res = await axios.get(`${BASE_URL}/quote`, {
        params: { symbol, token: this.apiKey },
      });
      const d = res.data;
      return {
        symbol,
        price: d.c,
        change: parseFloat((d.c - d.pc).toFixed(2)),
        percentChange: parseFloat((d.dp || 0).toFixed(2)),
        high: d.h,
        low: d.l,
        open: d.o,
        previousClose: d.pc,
        timestamp: new Date(d.t * 1000).toISOString(),
        source: "finnhub-rest",
      };
    } catch (err) {
      console.error(`[Finnhub] Quote fetch error for ${symbol}:`, err.message);
      return null;
    }
  }

  // ─── REST: News with sentiment ────────────────────────────────────

  async getMarketNews(category = "general", minId = 0) {
    if (!this.apiKey) return [];
    try {
      const res = await axios.get(`${BASE_URL}/news`, {
        params: { category, minId, token: this.apiKey },
      });
      return res.data.map((item) => ({
        id: item.id,
        headline: item.headline,
        summary: item.summary,
        source: item.source,
        url: item.url,
        image: item.image,
        category: item.category,
        datetime: new Date(item.datetime * 1000).toISOString(),
        related: item.related, // ticker symbols
        sentiment: null, // general news doesn't include sentiment
      }));
    } catch (err) {
      console.error("[Finnhub] News fetch error:", err.message);
      return [];
    }
  }

  async getCompanyNews(symbol, from, to) {
    if (!this.apiKey) return [];
    try {
      const res = await axios.get(`${BASE_URL}/company-news`, {
        params: { symbol, from, to, token: this.apiKey },
      });
      return res.data.slice(0, 20).map((item) => ({
        id: item.id,
        headline: item.headline,
        summary: item.summary,
        source: item.source,
        url: item.url,
        category: item.category,
        datetime: new Date(item.datetime * 1000).toISOString(),
        related: item.related,
      }));
    } catch (err) {
      console.error(`[Finnhub] Company news error for ${symbol}:`, err.message);
      return [];
    }
  }

  // ─── REST: News sentiment (requires premium, but we'll try) ───────

  async getNewsSentiment(symbol) {
    if (!this.apiKey) return null;
    try {
      const res = await axios.get(`${BASE_URL}/news-sentiment`, {
        params: { symbol, token: this.apiKey },
      });
      return {
        symbol,
        buzz: res.data.buzz, // { articlesInLastWeek, buzz, weeklyAverage }
        sentiment: res.data.sentiment, // { bearishPercent, bullishPercent }
        companyNewsScore: res.data.companyNewsScore,
        sectorAverageBullishPercent: res.data.sectorAverageBullishPercent,
        sectorAverageNewsScore: res.data.sectorAverageNewsScore,
      };
    } catch (err) {
      // Sentiment may not be available on free tier for all symbols
      return null;
    }
  }

  // ─── REST: Market status ──────────────────────────────────────────

  async getMarketStatus() {
    if (!this.apiKey) return { isOpen: false, source: "offline" };
    try {
      const res = await axios.get(`${BASE_URL}/stock/market-status`, {
        params: { exchange: "US", token: this.apiKey },
      });
      return {
        isOpen: res.data.isOpen,
        session: res.data.session,
        holiday: res.data.holiday,
        source: "finnhub",
      };
    } catch (err) {
      return { isOpen: false, source: "error" };
    }
  }
}

// Singleton
const finnhub = new FinnhubService();
export default finnhub;
