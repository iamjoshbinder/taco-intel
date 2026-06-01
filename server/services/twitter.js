import { TwitterApi } from "twitter-api-v2";

let client = null;

// Accounts to monitor
const MONITOR_ACCOUNTS = [
  "realDonaldTrump",
  "POTUS",
  "SecBessent",
  "HowardLutnick",
];

// Keywords that trigger event classification
const KEYWORDS = [
  "tariff", "trade", "deal", "negotiate",
  "military", "strike", "sanctions",
  "working on", "talks", "solution",
  "effective immediately", "announce",
];

export function initTwitter() {
  if (!process.env.TWITTER_BEARER_TOKEN) {
    console.warn("[Twitter] No bearer token — running in offline mode");
    return null;
  }

  client = new TwitterApi(process.env.TWITTER_BEARER_TOKEN);
  console.log("[Twitter] Client initialized (read-only)");
  return client;
}

/**
 * Search recent tweets from monitored accounts.
 * Uses the free tier search endpoint (limited to 1500 tweets/month).
 */
export async function searchRecentTweets() {
  if (!client) return [];

  const results = [];
  const accountQuery = MONITOR_ACCOUNTS.map((a) => `from:${a}`).join(" OR ");
  const query = `(${accountQuery}) (${KEYWORDS.join(" OR ")})`;

  try {
    const tweets = await client.v2.search(query, {
      max_results: 10,
      "tweet.fields": ["created_at", "author_id", "text"],
      expansions: ["author_id"],
    });

    if (tweets.data?.data) {
      for (const tweet of tweets.data.data) {
        const author = tweets.includes?.users?.find((u) => u.id === tweet.author_id);
        results.push({
          id: tweet.id,
          text: tweet.text,
          source: `X/@${author?.username || "unknown"}`,
          created_at: tweet.created_at,
        });
      }
    }
  } catch (err) {
    // Rate limit or auth errors are expected on free tier
    if (err.code === 429) {
      console.warn("[Twitter] Rate limited — will retry next interval");
    } else {
      console.error("[Twitter] Search error:", err.message);
    }
  }

  return results;
}
