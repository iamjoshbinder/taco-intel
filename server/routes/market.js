import { Router } from "express";
import marketData from "../services/marketData.js";
import { getAccount, getPositions } from "../services/alpaca.js";
import { getHistorical } from "../services/yahoo.js";

const router = Router();

// GET /api/market/quotes — all real-time quotes from stacked sources
router.get("/quotes", async (req, res) => {
  if (req.query.symbols) {
    const symbols = req.query.symbols.split(",");
    const quotes = await marketData.getQuotes(symbols);
    res.json(quotes);
  } else {
    res.json(marketData.getAllQuotes());
  }
});

// GET /api/market/macro — VIX, S&P, DOW, Oil, Gold, 10Y, USD
router.get("/macro", async (req, res) => {
  res.json({
    vix: marketData.getVIX(),
    macro: marketData.getMacro(),
  });
});

// GET /api/market/vix — VIX specifically (critical for playbook)
router.get("/vix", (req, res) => {
  const vix = marketData.getVIX();
  res.json(vix || { symbol: "VIX", price: null, source: "unavailable" });
});

// GET /api/market/status — market open/closed
router.get("/status", async (req, res) => {
  const status = await marketData.getMarketStatus();
  res.json(status);
});

// GET /api/market/news — Finnhub news feed
router.get("/news", async (req, res) => {
  const category = req.query.category || "general";
  const news = await marketData.getNews(category);
  res.json(news);
});

// GET /api/market/sentiment/:symbol — sentiment for a ticker
router.get("/sentiment/:symbol", async (req, res) => {
  const sentiment = await marketData.getSentiment(req.params.symbol);
  res.json(sentiment || { symbol: req.params.symbol, error: "not available" });
});

// GET /api/market/account — Alpaca paper account
router.get("/account", async (req, res) => {
  const account = await getAccount();
  res.json(account);
});

// GET /api/market/positions — Alpaca positions
router.get("/positions", async (req, res) => {
  const positions = await getPositions();
  res.json(positions);
});

// GET /api/market/history/:symbol — historical data from Yahoo
router.get("/history/:symbol", async (req, res) => {
  const { from, to } = req.query;
  const period1 = from || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const period2 = to || new Date().toISOString().slice(0, 10);
  const data = await getHistorical(req.params.symbol, period1, period2);
  res.json(data);
});

export default router;
