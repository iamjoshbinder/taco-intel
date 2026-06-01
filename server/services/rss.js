import RSSParser from "rss-parser";

const parser = new RSSParser();

// RSS feeds to monitor
const FEEDS = [
  {
    name: "Google News World",
    url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx1YlY4U0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US:en",
    category: "CONFLICT",
  },
  {
    name: "Google News Business",
    url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US:en",
    category: "TARIFF",
  },
  {
    name: "CNBC Top News",
    url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114",
    category: "TARIFF",
  },
  {
    name: "CNBC World",
    url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362",
    category: "CONFLICT",
  },
];

// Track seen items to avoid duplicates
const seenItems = new Set();

/**
 * Poll all RSS feeds and return new items since last poll.
 * Filters for trade/tariff/conflict-relevant headlines.
 */
export async function pollFeeds() {
  const relevantItems = [];

  const RELEVANCE_KEYWORDS = [
    "tariff", "trade war", "trade deal", "trade policy",
    "trump", "bessent", "lutnick", "navarro",
    "military", "strike", "conflict", "sanctions",
    "iran", "china", "eu", "mexico", "canada",
    "vix", "market crash", "sell-off", "rally",
    "ceasefire", "negotiation", "deal",
  ];

  for (const feed of FEEDS) {
    try {
      const result = await parser.parseURL(feed.url);
      for (const item of result.items.slice(0, 10)) {
        const itemId = item.guid || item.link || item.title;
        if (seenItems.has(itemId)) continue;
        seenItems.add(itemId);

        const text = `${item.title || ""} ${item.contentSnippet || ""}`.toLowerCase();
        const isRelevant = RELEVANCE_KEYWORDS.some((kw) => text.includes(kw));

        if (isRelevant) {
          relevantItems.push({
            source: feed.name,
            category: feed.category,
            title: item.title,
            text: item.contentSnippet || item.title,
            link: item.link,
            pubDate: item.pubDate || new Date().toISOString(),
          });
        }
      }
    } catch (err) {
      console.error(`[RSS] Error polling ${feed.name}:`, err.message);
    }
  }

  // Cap seen items memory at 5000
  if (seenItems.size > 5000) {
    const arr = [...seenItems];
    arr.splice(0, arr.length - 2000);
    seenItems.clear();
    arr.forEach((id) => seenItems.add(id));
  }

  return relevantItems;
}
