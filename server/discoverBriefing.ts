import { parseGoogleNewsRss } from "./knowledgeGuide.js";

export interface DiscoverNewsItem {
  id: string;
  headline: string;
  source: string;
  publishedAt: string | null;
  url: string;
  category: "disruption" | "trade" | "hardware";
  urgent: boolean;
  prompt: string;
}

export interface DiscoverBriefingPayload {
  generatedAt: string;
  urgentHeadline: string | null;
  newsCount: number;
  items: DiscoverNewsItem[];
}

const URGENT_RE =
  /\b(strike|strikes|blockade|alert|closure|closed|sanction|sanctions|embargo|disruption|chokepoint|seizure|tariff hike|emergency|halts?|suspended)\b/i;

const HARDWARE_RE =
  /\b(battery|batteries|lithium|humanoid|robot|robotics|actuator|semiconductor|wafer|chip|chips|drone|drones)\b/i;

const DISRUPTION_RE =
  /\b(strait|shipping lane|maritime|port|cargo|vessel|lng|freight|canal|red sea|gulf|caribbean|cuba|hormuz|panama|suez|strike|blockade|alert|halt|closure|suspended)\b/i;

const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4000;
const RSS_USER_AGENT = "GlobalRiskGuideBot/1.0 (+https://grc.design-bakery.com)";

const FEED_QUERIES = [
  '"shipping lane" OR "maritime corridor" OR "tariff" OR "customs" OR "strait" trade cargo port sanctions',
  '"lithium battery" OR "humanoid robot" OR "actuator" OR "semiconductor wafer" OR "agricultural drone" "supply chain" OR tariff OR "export control"',
];

let cachedPayload: DiscoverBriefingPayload | null = null;
let cachedAt = 0;

function extractPubDate(snippet: string): string | null {
  const m = snippet.match(/^\[([^\]]+)\]/);
  return m ? m[1].trim() : null;
}

function cleanPublisher(sourceLabel: string): string {
  const m = sourceLabel.match(/^Live News \((.+)\)$/);
  return m ? m[1].trim() : sourceLabel.trim() || "News";
}

function classifyItem(headline: string): DiscoverNewsItem["category"] {
  if (DISRUPTION_RE.test(headline)) return "disruption";
  if (HARDWARE_RE.test(headline)) return "hardware";
  return "trade";
}

/**
 * Pure helper converting one or more Google News RSS XML feeds into deduplicated,
 * urgency-ranked Discover news items. Never marks news as verifiedOfficial.
 */
export function buildDiscoverItemsFromRss(xmlList: string[], maxItems = 6): DiscoverNewsItem[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const items: DiscoverNewsItem[] = [];

  for (const xml of xmlList) {
    if (!xml) continue;
    const parsed = parseGoogleNewsRss(xml, maxItems);
    for (const entry of parsed) {
      const headline = entry.title.replace(/^Live News\s*·\s*/i, "").trim();
      const url = entry.url.trim();
      const normTitle = headline.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!headline || !url || seenUrls.has(url) || (normTitle && seenTitles.has(normTitle))) {
        continue;
      }
      seenUrls.add(url);
      if (normTitle) seenTitles.add(normTitle);

      const urgent = URGENT_RE.test(headline);
      const publishedAt = extractPubDate(entry.snippet);
      const category = classifyItem(headline);
      items.push({
        id: `news-${normTitle.slice(0, 28).replace(/\s+/g, "-") || items.length}`,
        headline,
        source: cleanPublisher(entry.source),
        publishedAt,
        url,
        category,
        urgent,
        prompt: `Analyze how this recent event affects global shipping routes, tariffs, and hardware supply chains: ${headline}`,
      });
    }
  }

  items.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    const tA = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tB = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return (Number.isNaN(tB) ? 0 : tB) - (Number.isNaN(tA) ? 0 : tA);
  });

  return items.slice(0, maxItems);
}

async function fetchRssXml(query: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      query
    )}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": RSS_USER_AGENT,
        Accept: "application/rss+xml, application/xml, text/xml",
      },
      signal: controller.signal,
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

export async function getDiscoverBriefing(options?: {
  forceRefresh?: boolean;
}): Promise<DiscoverBriefingPayload> {
  const now = Date.now();
  if (!options?.forceRefresh && cachedPayload && now - cachedAt < CACHE_TTL_MS) {
    return cachedPayload;
  }

  const settled = await Promise.allSettled(FEED_QUERIES.map((q) => fetchRssXml(q)));
  const xmlList = settled
    .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled" && Boolean(r.value))
    .map((r) => r.value);

  const items = buildDiscoverItemsFromRss(xmlList, 6);
  const topUrgent = items.find((i) => i.urgent) ?? items[0] ?? null;

  const payload: DiscoverBriefingPayload = {
    generatedAt: new Date(now).toISOString(),
    urgentHeadline: topUrgent ? topUrgent.headline : null,
    newsCount: items.length,
    items,
  };

  if (items.length > 0) {
    cachedPayload = payload;
    cachedAt = now;
  }

  return payload;
}
