import { describe, expect, it } from "vitest";
import {
  buildLiveNewsQuery,
  needsLiveNewsLookup,
  parseGoogleNewsRss,
} from "../server/knowledgeGuide.js";

describe("Live news detection, query building, and RSS parsing", () => {
  it("triggers live news lookup on breaking events and follow-up turns, skips greetings", () => {
    expect(needsLiveNewsLookup("why did us attack cuba")).toBe(true);
    expect(
      needsLiveNewsLookup("it was recent and few days ago, is it related to trade route?", [
        { role: "user", content: "why did us attack cuba" },
        { role: "assistant", content: "Bay of Pigs 1961..." },
      ])
    ).toBe(true);
    expect(needsLiveNewsLookup("Are there new tariff hikes on lithium batteries today?")).toBe(true);
    expect(needsLiveNewsLookup("hi")).toBe(false);
    expect(needsLiveNewsLookup("thanks!")).toBe(false);
    expect(needsLiveNewsLookup("What is UL 2271?")).toBe(false);
  });

  it("carries topic terms from the previous user message into pronoun follow-up queries", () => {
    const query = buildLiveNewsQuery(
      "it was recent and few days ago, is it related to trade route?",
      [
        { role: "user", content: "why did us attack cuba" },
        { role: "assistant", content: "Quick history note..." },
      ]
    );
    expect(query).toContain("US");
    expect(query.toLowerCase()).toContain("attack");
    expect(query.toLowerCase()).toContain("cuba");
    expect(query.toLowerCase()).toContain("trade");
    expect(query.toLowerCase()).toContain("route");
    expect(query.length).toBeLessThanOrEqual(120);
  });

  it("parses Google News RSS safely with verifiedOfficial set to false", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss><channel>
        <item>
          <title>LNG Tankers Change Course After Strikes on Cuba - Yahoo Finance</title>
          <link>https://news.google.com/rss/articles/abc123</link>
          <pubDate>Wed, 30 Dec 2026 08:15:00 GMT</pubDate>
          <source url="https://finance.yahoo.com">Yahoo Finance</source>
        </item>
        <item>
          <title>U.S. &amp; Cuba trade talks &quot;ongoing&quot; - BBC</title>
          <link>https://news.google.com/rss/articles/def456</link>
          <pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate>
          <source url="https://bbc.com">BBC</source>
        </item>
      </channel></rss>`;

    const items = parseGoogleNewsRss(xml, 5);
    expect(items).toHaveLength(2);
    expect(items[0].verifiedOfficial).toBe(false);
    expect(items[0].jurisdictionId).toBe("global");
    expect(items[0].source).toBe("Live News (Yahoo Finance)");
    expect(items[0].title).toBe("Live News · LNG Tankers Change Course After Strikes on Cuba");
    expect(items[1].title).toContain('U.S. & Cuba trade talks "ongoing"');
    expect(items[1].source).toBe("Live News (BBC)");
  });
});
