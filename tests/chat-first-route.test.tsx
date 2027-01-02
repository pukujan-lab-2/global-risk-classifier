import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("../src/components/GlobeCanvas.js", () => ({ GlobeCanvas: () => null }));
vi.mock("../src/components/spatial/BlueprintWorkspace.js", () => ({ BlueprintWorkspace: () => null }));
vi.mock("../src/components/spatial/GraphWorkspace.js", () => ({ GraphWorkspace: () => null }));
import { isChatFirstPath, pathToSpatialView, spatialViewToPath } from "../src/routeUtils.js";
import { detectInlineWidgetKind } from "../src/components/chatFirst/widgetMeta.js";
import { ZoomableRouteMap } from "../src/components/chatFirst/ZoomableRouteMap.js";
import { RichAnswerText } from "../src/components/RichAnswerText.js";
import { MultiChain2DGraph } from "../src/components/spatial/MultiChain2DGraph.js";
import { InlineChatComponentCard } from "../src/components/chatFirst/InlineChatComponentCard.js";
import { ResearchDeskHome } from "../src/components/chatFirst/ResearchDeskHome.js";
import { buildDiscoverItemsFromRss } from "../server/discoverBriefing.js";
import { JURISDICTION_ATLAS } from "../server/catalog.js";

describe("Chat-First separate route & inline widgets", () => {
  it("defaults / and /chat to Chat View while keeping classic routes separate", () => {
    expect(isChatFirstPath("/")).toBe(true);
    expect(isChatFirstPath("/chat")).toBe(true);
    expect(isChatFirstPath("/chat/")).toBe(true);
    expect(isChatFirstPath("/analytics")).toBe(false);
    expect(isChatFirstPath("/globe")).toBe(false);
    expect(isChatFirstPath("/blueprint")).toBe(false);
    expect(isChatFirstPath("/graph")).toBe(false);
    expect(isChatFirstPath("/vr")).toBe(false);
    expect(pathToSpatialView("/globe").workspace).toBe("globe");
    expect(pathToSpatialView("/analytics").workspace).toBe("analytics");
    expect(spatialViewToPath("analytics", false)).toBe("/analytics");
  });

  it("maps explicit show/open requests to inline chat components without auto-opening normal questions", () => {
    expect(detectInlineWidgetKind("Show the 3D blueprint and parts")).toBe("blueprint");
    expect(detectInlineWidgetKind("Open the supply graph")).toBe("graph");
    expect(detectInlineWidgetKind("Show my route on the globe")).toBe("globe");
    expect(detectInlineWidgetKind("Show suppliers and sanctions")).toBe("suppliers");
    expect(detectInlineWidgetKind("Show tariffs and HS code")).toBe("tariffs");
    expect(detectInlineWidgetKind("Show safety law and customs rulings")).toBe("rulings");
    expect(detectInlineWidgetKind("Show port logistics and corridors")).toBe("logistics");
    expect(detectInlineWidgetKind("Open file uploads for certificates")).toBe("uploads");
    expect(detectInlineWidgetKind("Show data freshness benchmarks")).toBe("benchmarks");
    expect(detectInlineWidgetKind("Show the 5-pillar risk overview")).toBe("risk");

    // Normal conversational questions must NOT auto-open full cards
    expect(
      detectInlineWidgetKind("Source 48V lithium-ion battery packs from China and sell in California")
    ).toBeNull();
    expect(
      detectInlineWidgetKind("Check rules for solar freeze dryers from China into Texas")
    ).toBeNull();
    expect(
      detectInlineWidgetKind("Compare shipping agricultural drones from Vietnam vs China to the US")
    ).toBeNull();
    expect(detectInlineWidgetKind("What are the tariffs on lithium batteries?")).toBeNull();
  });

  it("renders ZoomableRouteMap cleanly with zero NaN and zero fake starter data", () => {
    const byId = new Map(JURISDICTION_ATLAS.map((loc) => [loc.id, loc]));
    const emptyHtml = renderToStaticMarkup(
      <ZoomableRouteMap routeStops={[]} byId={byId} tone="clarity" />
    );
    expect(emptyHtml).toContain("No active route stops yet");
    expect(emptyHtml).not.toMatch(/NaN|Complete E-bike|UL 2849/);

    const routeHtml = renderToStaticMarkup(
      <ZoomableRouteMap
        routeStops={[
          { id: "cn", role: "origin" },
          { id: "nyc", role: "sell" },
        ]}
        byId={byId}
        tone="clarity"
      />
    );
    expect(routeHtml).toContain("China");
    expect(routeHtml).toContain("Zoom in map");
    expect(routeHtml).not.toContain("NaN");
  });

  it("renders RichAnswerText with readable high-contrast tokens and inline semantic highlights", () => {
    const sample =
      "## Summary\n\n**Retail rules:** Check UL 2271 for ~10–30% duty on [CPSC](https://cpsc.gov) — missing certs trigger stop-sale orders and `UFLPA` detention.\n\n- First item";

    const clarityHtml = renderToStaticMarkup(<RichAnswerText text={sample} tone="clarity" />);
    expect(clarityHtml).toContain("#0F172A");
    expect(clarityHtml).toContain("#334155");
    expect(clarityHtml).toContain("#15368A");
    expect(clarityHtml).toContain("#B45309");
    expect(clarityHtml).toContain("#C81E1E");
    expect(clarityHtml).not.toContain("#CBD5E1");
    expect(clarityHtml).not.toContain("#F8FAFC");

    const telemetryHtml = renderToStaticMarkup(<RichAnswerText text={sample} tone="telemetry" />);
    expect(telemetryHtml).toContain("#F8FAFC");
    expect(telemetryHtml).toContain("#CBD5E1");
    expect(telemetryHtml).toContain("#78D5E3");
    expect(telemetryHtml).toContain("#FBBF24");
    expect(telemetryHtml).toContain("#FB7185");
  });

  it("renders MultiChain2DGraph cleanly in Clarity light mode with zero NaN", () => {
    const byId = new Map(JURISDICTION_ATLAS.map((loc) => [loc.id, loc]));
    const html = renderToStaticMarkup(
      <MultiChain2DGraph
        supplyChain={{
          productCategory: "48V Lithium-Ion Battery Pack",
          modelPreset: "procedural",
          generatedLive: false,
          upstreamRequired: false,
          recommendedSummary: "Test summary",
          hubComparisons: [],
          assemblySteps: [],
          components: [
            {
              id: "cells",
              component: "Lithium-Ion Cell Array",
              shape: "box",
              shareNote: "Primary energy storage",
              whereToSource: "Shenzhen",
              primaryOriginId: "cn",
              primaryOriginName: "China",
              alternateOriginId: "vn",
              alternateOriginName: "Vietnam",
              primaryTariffPct: 25,
              alternateTariffPct: 3,
              primaryTransitDays: 30,
              alternateTransitDays: 35,
              primaryCostTier: "low",
              alternateCostTier: "medium",
              differenceSummary: "Lower duty in Vietnam",
              tariffNote: "Section 301",
              logisticsNote: "Class 9",
              rawMaterials: [
                { name: "Lithium carbonate", originId: "cn", origin: "China", riskLevel: "high" },
              ],
            },
          ],
        }}
        routeStops={[
          { id: "cn", role: "origin" },
          { id: "nyc", role: "sell" },
        ]}
        byId={byId}
        compact
        tone="clarity"
      />
    );
    expect(html).toContain("Trace a component");
    expect(html).toContain("bg-background");
    expect(html).not.toContain("bg-[#071320]/95");
    expect(html).not.toContain("NaN");
  });

  it("keeps 3D blueprint title untruncated and reflects hub overrides in Parts List", () => {
    const byId = new Map(JURISDICTION_ATLAS.map((loc) => [loc.id, loc]));
    const html = renderToStaticMarkup(
      <InlineChatComponentCard
        turnId="t1"
        kind="blueprint"
        tone="telemetry"
        is3dActive={false}
        onActivate3d={() => {}}
        onDeactivate3d={() => {}}
        atlas={JURISDICTION_ATLAS}
        byId={byId}
        metricsById={new Map()}
        routeStops={[
          { id: "cn", role: "origin" },
          { id: "vn", role: "assemble" },
          { id: "nyc", role: "sell" },
        ]}
        previewStops={null}
        selectedProducts={[
          {
            id: "choice-48v-battery-vn",
            name: "48V Lithium-Ion Battery Pack (Vietnam Assembly)",
            type: "custom",
            isStandalone: true,
          },
        ]}
        supplyChain={{
          productCategory: "48V Lithium-Ion Battery Pack (Vietnam Assembly)",
          modelPreset: "procedural",
          generatedLive: true,
          upstreamRequired: true,
          recommendedSummary: "Vietnam assembly",
          hubComparisons: [],
          assemblySteps: [],
          components: [
            {
              id: "enc",
              component: "ABS/PC Battery Enclosure",
              shape: "box",
              shareNote: "Housing",
              whereToSource: "Vietnam",
              primaryOriginId: "cn",
              primaryOriginName: "China",
              alternateOriginId: "vn",
              alternateOriginName: "Vietnam",
              primaryTariffPct: 6.5,
              alternateTariffPct: 3.1,
              primaryTransitDays: 25,
              alternateTransitDays: 28,
              primaryCostTier: "low",
              alternateCostTier: "low",
              differenceSummary: "Vietnam lowers duty",
              tariffNote: "MFN",
              logisticsNote: "Ocean",
              hs6Code: "392690",
              rawMaterials: [],
            },
          ],
        }}
        supplyLoading={false}
        analytics={null}
        corridorForecasts={[]}
        hubOverrides={{
          enc: {
            hubId: "vn",
            hubName: "Vietnam",
            code: "VN",
            tariffPct: 3.1,
            transitDays: 28,
            costTier: "low",
            note: "Vietnam assembly hub",
          },
        }}
        hasUploadedDocs={false}
        uploadingFiles={false}
        lastIngestResult={null}
        onSelectLocation={() => {}}
        onOverridePartHub={() => {}}
        onDropHubOnRoute={() => {}}
        onPreviewRoute={() => {}}
        onUploadFiles={() => {}}
        onOpenUploads={() => {}}
        onAskRule={() => {}}
        onOpenReport={() => {}}
      />
    );
    expect(html).toContain("shrink-0 whitespace-nowrap text-sm font-semibold text-foreground");
    expect(html).not.toContain("whitespace-nowrap sm:truncate text-sm font-semibold");
    expect(html).toContain("Vietnam (Override)");
    expect(html).toContain("~3.1%");
  });

  it("renders ResearchDeskHome cleanly in Technical dark and Friendly light modes", () => {
    const briefing = {
      generatedAt: "2027-01-01T20:00:00.000Z",
      urgentHeadline: "Florida Straits LNG lanes on alert",
      newsCount: 2,
      items: [
        {
          id: "n1",
          headline: "Florida Straits LNG lanes on alert",
          source: "WSJ",
          publishedAt: "Fri, 01 Jan 2027 19:00:00 GMT",
          url: "https://example.com/lng",
          category: "disruption" as const,
          urgent: true,
          prompt: "Analyze Florida Straits",
        },
      ],
    };

    for (const tone of ["telemetry", "clarity"] as const) {
      const html = renderToStaticMarkup(
        <ResearchDeskHome
          tone={tone}
          briefing={briefing}
          corridorCount={4}
          onAsk={() => {}}
          onOpenGlobe={() => {}}
        />
      );
      expect(html).toContain("URGENT");
      expect(html).toContain("Florida Straits LNG lanes on alert");
      expect(html).toContain("News (2)");
      expect(html).toContain("Global Trade Corridors");
      expect(html).toContain("4 live corridors");
      expect(html).toContain("48V Battery Pack");
      expect(html).toContain("Humanoid Actuator");
      expect(html).toContain("Agricultural Drone");
      expect(html).toContain("AI Compute Wafer");
      expect(html).not.toContain("Every route.");
      expect(html).not.toContain("Complete E-bike");
      expect(html).not.toContain("NaN");
    }
  });

  it("parses, deduplicates, and prioritizes urgent headlines in buildDiscoverItemsFromRss", () => {
    expect(buildDiscoverItemsFromRss([])).toEqual([]);
    const rssA = `<rss><channel>
      <item>
        <title>Routine port volume report rises slightly - Reuters</title>
        <link>https://news.example.com/routine</link>
        <pubDate>Thu, 31 Dec 2026 12:00:00 GMT</pubDate>
        <source>Reuters</source>
      </item>
      <item>
        <title>Strikes trigger alert along maritime shipping lane - WSJ</title>
        <link>https://news.example.com/urgent</link>
        <pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate>
        <source>WSJ</source>
      </item>
    </channel></rss>`;
    const rssDup = `<rss><channel>
      <item>
        <title>Strikes trigger alert along maritime shipping lane - WSJ</title>
        <link>https://news.example.com/urgent-2</link>
        <pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate>
        <source>WSJ</source>
      </item>
    </channel></rss>`;

    const items = buildDiscoverItemsFromRss([rssA, rssDup], 6);
    expect(items).toHaveLength(2);
    expect(items[0].urgent).toBe(true);
    expect(items[0].headline).toContain("Strikes trigger alert");
    expect(items[0].source).toBe("WSJ");
    expect(items[1].urgent).toBe(false);
  });

  it("renders clickable live chokepoints and hubs on ZoomableRouteMap when no route is set yet", () => {
    const byId = new Map(JURISDICTION_ATLAS.map((loc) => [loc.id, loc]));
    const html = renderToStaticMarkup(
      <ZoomableRouteMap
        routeStops={[]}
        byId={byId}
        tone="telemetry"
        onSelectLocation={() => {}}
        onAskCorridor={() => {}}
        corridorForecasts={[
          {
            kind: "statistical_forecast",
            corridorId: "red_sea_suez",
            asOfDate: "2027-01-01",
            horizonDays: 30,
            disruptionProb30d: 0.42,
            confidenceBand: { low: 0.3, high: 0.55 },
            baselineRate30d: 0.12,
            gdeltZVol: null,
            gdeltTone7d: null,
            portwatchTransitDeltaPct: null,
            activeOfficialAdvisories: 1,
            drivers: [],
            modelVersion: "grc-corridor-prior-v1",
            nonCommercialFeaturesUsed: false,
            unknownGaps: [],
          },
          {
            kind: "statistical_forecast",
            corridorId: "panama_canal",
            asOfDate: "2027-01-01",
            horizonDays: 30,
            disruptionProb30d: 0.18,
            confidenceBand: { low: 0.1, high: 0.28 },
            baselineRate30d: 0.1,
            gdeltZVol: null,
            gdeltTone7d: null,
            portwatchTransitDeltaPct: null,
            activeOfficialAdvisories: 0,
            drivers: [],
            modelVersion: "grc-corridor-prior-v1",
            nonCommercialFeaturesUsed: false,
            unknownGaps: [],
          },
        ]}
      />
    );
    expect(html).toContain("Red Sea / Suez");
    expect(html).toContain("42%");
    expect(html).toContain("Panama Canal");
    expect(html).toContain("18%");
    expect(html).not.toContain("No active route stops yet");
    expect(html).not.toContain("NaN");
  });
});
