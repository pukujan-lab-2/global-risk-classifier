import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isChatFirstPath, pathToSpatialView, spatialViewToPath } from "../src/routeUtils.js";
import { detectInlineWidgetKind } from "../src/components/chatFirst/widgetMeta.js";
import { ZoomableRouteMap } from "../src/components/chatFirst/ZoomableRouteMap.js";
import { RichAnswerText } from "../src/components/RichAnswerText.js";
import { JURISDICTION_ATLAS } from "../server/catalog.js";

describe("Chat-First separate route & inline widgets", () => {
  it("isolates /chat from all classic routes", () => {
    expect(isChatFirstPath("/chat")).toBe(true);
    expect(isChatFirstPath("/chat/")).toBe(true);
    expect(isChatFirstPath("/")).toBe(false);
    expect(isChatFirstPath("/globe")).toBe(false);
    expect(isChatFirstPath("/blueprint")).toBe(false);
    expect(isChatFirstPath("/graph")).toBe(false);
    expect(isChatFirstPath("/vr")).toBe(false);
    expect(pathToSpatialView("/globe").workspace).toBe("globe");
    expect(spatialViewToPath("analytics", false)).toBe("/");
  });

  it("maps natural requests to inline chat components", () => {
    expect(detectInlineWidgetKind("Show the 3D blueprint and parts")).toBe("blueprint");
    expect(detectInlineWidgetKind("Open the supply graph")).toBe("graph");
    expect(detectInlineWidgetKind("Show my route on the globe")).toBe("globe");
    expect(detectInlineWidgetKind("Screen suppliers for sanctions")).toBe("suppliers");
    expect(detectInlineWidgetKind("What are the tariffs and HS code?")).toBe("tariffs");
    expect(detectInlineWidgetKind("Check safety law and customs rulings")).toBe("rulings");
    expect(detectInlineWidgetKind("Show port logistics and corridors")).toBe("logistics");
    expect(detectInlineWidgetKind("Upload BOM certificate")).toBe("uploads");
    expect(detectInlineWidgetKind("Show data freshness benchmarks")).toBe("benchmarks");
    expect(detectInlineWidgetKind("Show the 5-pillar risk overview")).toBe("risk");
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

  it("renders RichAnswerText with readable high-contrast tokens for both Clarity and Telemetry", () => {
    const sample =
      "## Summary\n\n**Key rule:** Check `UL 2849` on [CPSC](https://cpsc.gov).\n\n- First item";

    const clarityHtml = renderToStaticMarkup(<RichAnswerText text={sample} tone="clarity" />);
    expect(clarityHtml).toContain("#0F172A");
    expect(clarityHtml).toContain("#1E293B");
    expect(clarityHtml).toContain("#15368A");
    expect(clarityHtml).not.toContain("#C4D7E6");
    expect(clarityHtml).not.toContain("#EBF4FA");

    const telemetryHtml = renderToStaticMarkup(<RichAnswerText text={sample} tone="telemetry" />);
    expect(telemetryHtml).toContain("#EBF4FA");
    expect(telemetryHtml).toContain("#C4D7E6");
  });
});
