import finnhub from "./finnhub.js";
import { getYahooQuotes, getVIX, getMacroSnapshot } from "./yahoo.js";
import { getQuotes as getAlpacaQuotes } from "./alpaca.js";
import EventEmitter from "events";

/**
 * Unified Market Data Service
 *
 * Stacks multiple free data sources with fallback priority:
 *   1. Finnhub WebSocket (real-time equities)
 *   2. Yahoo Finance (VIX, futures, macro — no key needed)
 *   3. Alpaca (backup, if configured)
 *
 * Provides a single interface for the rest of the app.
 */
class MarketDataService extends EventEmitter {
  constructor() {
    super();
    this.latestQuotes = new Map();
    this.macroData = [];
    this.vix = null;
    this.marketStatus = null;
    this.pollInterval = null;
  }

  async init() {
    // 1. Initialize Finnhub WebSocket for real-time equities
    const finnhubReady = finnhub.init();
    if (finnhubReady) {
      const equitySymbols = ["SPY", "QQQ", "GLD", "USO", "XLE", "LMT", "RTX", "JETS", "XLF"];
      finnhub.connectWebSocket(equitySymbols);

      finnhub.on("quote", (quote) => {
        this.latestQuotes.set(quote.symbol, quote);
        this.emit("quote", quote);
      });

      console.log("[MarketData] Finnhub WebSocket connected for real-time equities");
    }

    // 2. Initial Yahoo Finance fetch for VIX + macro
    await this._refreshYahoo();

    // 3. Start polling Yahoo every 30 seconds (for VIX + macro that Finnhub doesn't cover)
    this.pollInterval = setInterval(() => this._refreshYahoo(), 30000);

    // 4. Seed Finnhub REST quotes if WS hasn't fired yet
    if (finnhubReady) {
      const seeded = finnhub.getQuotes();
      for (const q of seeded) {
        this.latestQuotes.set(q.symbol, q);
      }
    }

    console.log("[MarketData] Unified market data service initialized");
  }

  async _refreshYahoo() {
    try {
      // VIX is critical for playbook signals
      const vixData = await getVIX();
      if (vixData && vixData.price != null) {
        this.vix = vixData;
        this.latestQuotes.set("VIX", vixData);
        this.emit("vix", vixData);
      }

      // Full macro snapshot
      const macro = await getMacroSnapshot();
      this.macroData = macro.filter((m) => m.price != null);
      for (const m of this.macroData) {
        this.latestQuotes.set(m.symbol, m);
      }
    } catch (err) {
      console.error("[MarketData] Yahoo refresh error:", err.message);
    }
  }

  /**
   * Get all latest quotes (merged from all sources)
   */
  getAllQuotes() {
    return [...this.latestQuotes.values()];
  }

  /**
   * Get quotes for specific symbols, with source fallback
   */
  async getQuotes(symbols) {
    const results = [];

    for (const symbol of symbols) {
      // Check cache first (Finnhub WS keeps this updated in real-time)
      const cached = this.latestQuotes.get(symbol);
      if (cached && cached.price != null) {
        results.push(cached);
        continue;
      }

      // Try Finnhub REST
      const fhQuote = await finnhub.fetchQuote(symbol);
      if (fhQuote && fhQuote.price != null) {
        this.latestQuotes.set(symbol, fhQuote);
        results.push(fhQuote);
        continue;
      }

      // Fallback to Yahoo
      const yahooResults = await getYahooQuotes([symbol]);
      if (yahooResults[0] && yahooResults[0].price != null) {
        this.latestQuotes.set(symbol, yahooResults[0]);
        results.push(yahooResults[0]);
        continue;
      }

      results.push({ symbol, price: null, source: "none" });
    }

    return results;
  }

  /**
   * Get VIX current value
   */
  getVIX() {
    return this.vix;
  }

  /**
   * Get macro snapshot (VIX, S&P, DOW, Oil, Gold, 10Y, USD)
   */
  getMacro() {
    return this.macroData;
  }

  /**
   * Get market status
   */
  async getMarketStatus() {
    if (this.marketStatus && Date.now() - this.marketStatus._fetchedAt < 60000) {
      return this.marketStatus;
    }
    const status = await finnhub.getMarketStatus();
    this.marketStatus = { ...status, _fetchedAt: Date.now() };
    return status;
  }

  /**
   * Get news with optional sentiment
   */
  async getNews(category = "general") {
    return finnhub.getMarketNews(category);
  }

  /**
   * Get sentiment for a specific symbol
   */
  async getSentiment(symbol) {
    return finnhub.getNewsSentiment(symbol);
  }

  shutdown() {
    if (this.pollInterval) clearInterval(this.pollInterval);
    finnhub.disconnect();
  }
}

const marketData = new MarketDataService();
export default marketData;
