import db from "../db.js";
import { classifyEvent } from "./classifier.js";
import { pollFeeds } from "./rss.js";
import { searchRecentTweets } from "./twitter.js";
import { getNews } from "./alpaca.js";
import finnhub from "./finnhub.js";
import { eventAlert } from "./alerts.js";

// Track processed items to avoid duplicates
const processedIds = new Set();

// Track last Finnhub news ID to only get new items
let lastFinnhubNewsId = 0;

/**
 * Process a single event: classify it, store it, and return alert if needed
 */
export function processEvent(text, source, manualType = null, manualStep = null) {
  // If manually classified, use that
  if (manualType && manualStep) {
    const stmt = db.prepare(
      "INSERT INTO events (type, step, source, text, auto_classified) VALUES (?, ?, ?, ?, 0)"
    );
    const result = stmt.run(manualType, manualStep, source, text);
    return {
      event: {
        id: result.lastInsertRowid,
        ts: new Date().toISOString(),
        type: manualType,
        step: manualStep,
        source,
        text,
        auto_classified: false,
      },
      classification: null,
      alert: null,
    };
  }

  // Auto-classify
  const classification = classifyEvent(text, source);
  if (!classification) return null;

  // Only store if confidence is above threshold
  if (classification.confidence < 0.4) return null;

  const stmt = db.prepare(
    "INSERT INTO events (type, step, source, text, auto_classified) VALUES (?, ?, ?, ?, 1)"
  );
  const result = stmt.run(classification.type, classification.step, source, text);

  const event = {
    id: result.lastInsertRowid,
    ts: new Date().toISOString(),
    type: classification.type,
    step: classification.step,
    source,
    text,
    auto_classified: true,
  };

  const alert = eventAlert(event, classification);

  return { event, classification, alert };
}

/**
 * Poll all automated sources for new events
 */
export async function pollAllSources() {
  const newEvents = [];

  // 1. Finnhub News (primary — has sentiment context)
  try {
    const finnhubNews = await finnhub.getMarketNews("general", lastFinnhubNewsId);
    for (const item of finnhubNews) {
      const itemId = `finnhub:${item.id}`;
      if (processedIds.has(itemId)) continue;
      processedIds.add(itemId);

      // Update cursor
      if (item.id > lastFinnhubNewsId) lastFinnhubNewsId = item.id;

      const text = `${item.headline} ${item.summary || ""}`;
      const result = processEvent(text, `Finnhub/${item.source}`);
      if (result) newEvents.push(result);
    }
  } catch (err) {
    console.error("[Ingest] Finnhub news error:", err.message);
  }

  // 2. RSS Feeds (Reuters, CNBC)
  try {
    const rssItems = await pollFeeds();
    for (const item of rssItems) {
      const itemId = `rss:${item.link || item.title}`;
      if (processedIds.has(itemId)) continue;
      processedIds.add(itemId);

      const result = processEvent(item.text || item.title, item.source);
      if (result) newEvents.push(result);
    }
  } catch (err) {
    console.error("[Ingest] RSS poll error:", err.message);
  }

  // 3. Twitter/X
  try {
    const tweets = await searchRecentTweets();
    for (const tweet of tweets) {
      const itemId = `twitter:${tweet.id}`;
      if (processedIds.has(itemId)) continue;
      processedIds.add(itemId);

      const result = processEvent(tweet.text, tweet.source);
      if (result) newEvents.push(result);
    }
  } catch (err) {
    console.error("[Ingest] Twitter poll error:", err.message);
  }

  // 4. Alpaca News (backup)
  try {
    const news = await getNews(["SPY", "QQQ", "GLD", "USO"], 10);
    for (const item of news) {
      const itemId = `alpaca:${item.id}`;
      if (processedIds.has(itemId)) continue;
      processedIds.add(itemId);

      const text = `${item.headline} ${item.summary || ""}`;
      const result = processEvent(text, `Alpaca/${item.source}`);
      if (result) newEvents.push(result);
    }
  } catch (err) {
    console.error("[Ingest] Alpaca news error:", err.message);
  }

  // Cap memory
  if (processedIds.size > 10000) {
    const arr = [...processedIds];
    arr.splice(0, arr.length - 5000);
    processedIds.clear();
    arr.forEach((id) => processedIds.add(id));
  }

  return newEvents;
}
