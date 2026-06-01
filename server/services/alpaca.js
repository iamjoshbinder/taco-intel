import Alpaca from "@alpacahq/alpaca-trade-api";

let alpaca = null;

export function initAlpaca() {
  if (!process.env.ALPACA_API_KEY || !process.env.ALPACA_SECRET_KEY) {
    console.warn("[Alpaca] No API keys configured — running in offline mode");
    return null;
  }

  alpaca = new Alpaca({
    keyId: process.env.ALPACA_API_KEY,
    secretKey: process.env.ALPACA_SECRET_KEY,
    paper: process.env.ALPACA_PAPER !== "false",
  });

  console.log("[Alpaca] Initialized in", process.env.ALPACA_PAPER !== "false" ? "PAPER" : "LIVE", "mode");
  return alpaca;
}

/**
 * Get current quotes for a list of symbols
 */
export async function getQuotes(symbols = ["SPY", "QQQ", "GLD", "USO", "VXX", "XLE", "LMT"]) {
  if (!alpaca) return symbols.map((s) => ({ symbol: s, price: null, change: null }));

  try {
    const bars = await alpaca.getLatestBars(symbols);
    return symbols.map((symbol) => {
      const bar = bars[symbol];
      return {
        symbol,
        price: bar ? bar.ClosePrice : null,
        high: bar ? bar.HighPrice : null,
        low: bar ? bar.LowPrice : null,
        volume: bar ? bar.Volume : null,
        timestamp: bar ? bar.Timestamp : null,
      };
    });
  } catch (err) {
    console.error("[Alpaca] Quote error:", err.message);
    return symbols.map((s) => ({ symbol: s, price: null, error: err.message }));
  }
}

/**
 * Get account info
 */
export async function getAccount() {
  if (!alpaca) return { status: "OFFLINE", equity: null, buying_power: null };

  try {
    const account = await alpaca.getAccount();
    return {
      status: account.status,
      equity: parseFloat(account.equity),
      buying_power: parseFloat(account.buying_power),
      cash: parseFloat(account.cash),
      portfolio_value: parseFloat(account.portfolio_value),
      pattern_day_trader: account.pattern_day_trader,
    };
  } catch (err) {
    console.error("[Alpaca] Account error:", err.message);
    return { status: "ERROR", error: err.message };
  }
}

/**
 * Get current positions
 */
export async function getPositions() {
  if (!alpaca) return [];

  try {
    const positions = await alpaca.getPositions();
    return positions.map((p) => ({
      symbol: p.symbol,
      qty: parseFloat(p.qty),
      market_value: parseFloat(p.market_value),
      unrealized_pl: parseFloat(p.unrealized_pl),
      unrealized_plpc: parseFloat(p.unrealized_plpc),
      current_price: parseFloat(p.current_price),
      avg_entry_price: parseFloat(p.avg_entry_price),
    }));
  } catch (err) {
    console.error("[Alpaca] Positions error:", err.message);
    return [];
  }
}

/**
 * Get news from Alpaca
 */
export async function getNews(symbols = ["SPY", "QQQ"], limit = 20) {
  if (!alpaca) return [];

  try {
    const news = await alpaca.getNews({ symbols, limit });
    return news.map((n) => ({
      id: n.id,
      headline: n.headline,
      summary: n.summary,
      source: n.source,
      url: n.url,
      symbols: n.symbols,
      created_at: n.created_at,
    }));
  } catch (err) {
    console.error("[Alpaca] News error:", err.message);
    return [];
  }
}
