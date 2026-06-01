import YahooFinance from "yahoo-finance2";
const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

// VIX and other symbols that are hard to get free elsewhere
const YAHOO_SYMBOLS = {
  "^VIX": "VIX",
  "^GSPC": "S&P 500",
  "^DJI": "DOW",
  "^IXIC": "NASDAQ",
  "CL=F": "Crude Oil",
  "GC=F": "Gold Futures",
  "^TNX": "10Y Treasury",
  "DX-Y.NYB": "USD Index",
};

/**
 * Fetch real-time quote from Yahoo Finance.
 * No API key needed — uses the unofficial yahoo-finance2 library.
 */
export async function getYahooQuote(symbol) {
  try {
    const result = await yahooFinance.quote(symbol);
    return {
      symbol: YAHOO_SYMBOLS[symbol] || symbol,
      rawSymbol: symbol,
      price: result.regularMarketPrice,
      change: result.regularMarketChange,
      percentChange: result.regularMarketChangePercent,
      high: result.regularMarketDayHigh,
      low: result.regularMarketDayLow,
      open: result.regularMarketOpen,
      previousClose: result.regularMarketPreviousClose,
      volume: result.regularMarketVolume,
      marketState: result.marketState, // PRE, REGULAR, POST, CLOSED
      timestamp: result.regularMarketTime instanceof Date
        ? result.regularMarketTime.toISOString()
        : result.regularMarketTime
          ? new Date(result.regularMarketTime).toISOString()
          : new Date().toISOString(),
      source: "yahoo",
    };
  } catch (err) {
    console.error(`[Yahoo] Quote error for ${symbol}:`, err.message);
    return {
      symbol: YAHOO_SYMBOLS[symbol] || symbol,
      rawSymbol: symbol,
      price: null,
      error: err.message,
      source: "yahoo",
    };
  }
}

/**
 * Fetch multiple quotes at once.
 */
export async function getYahooQuotes(symbols) {
  const results = await Promise.allSettled(symbols.map((s) => getYahooQuote(s)));
  return results.map((r) => (r.status === "fulfilled" ? r.value : { symbol: "ERROR", price: null, source: "yahoo" }));
}

/**
 * Get VIX specifically — this is the primary use for Yahoo in our stack.
 */
export async function getVIX() {
  return getYahooQuote("^VIX");
}

/**
 * Get key macro indicators: VIX, S&P 500, DOW, Oil, Gold, 10Y, USD.
 */
export async function getMacroSnapshot() {
  const symbols = Object.keys(YAHOO_SYMBOLS);
  return getYahooQuotes(symbols);
}

/**
 * Get historical data for backtesting playbook patterns.
 */
export async function getHistorical(symbol, period1, period2) {
  try {
    const result = await yahooFinance.chart(symbol, {
      period1,
      period2,
      interval: "1d",
    });
    return result.quotes.map((q) => ({
      date: q.date,
      open: q.open,
      high: q.high,
      low: q.low,
      close: q.close,
      volume: q.volume,
    }));
  } catch (err) {
    console.error(`[Yahoo] Historical error for ${symbol}:`, err.message);
    return [];
  }
}
