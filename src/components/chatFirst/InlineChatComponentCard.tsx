import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Expand, FileDown, Minus, Plus, RotateCcw } from "lucide-react";
import type { CorridorDisruptionForecast } from "../../../server/dataModel.js";
import type { ProjectIngestResult } from "../../../server/projectIngest.js";
import type { SupplyChainAnalysis } from "../../../server/supplyChainEngine.js";
import type { ComponentHubOverride } from "../spatial/hubCatalog.js";
import type {
  JurisdictionSummary,
  ProductSpec,
  RouteStop,
} from "../../../server/types.js";
import {
  buildFivePillarScorecard,
  filterAnalyticsForResearch,
} from "../../lib/analyticsPivot.js";
import type { ComplianceAnalyticsData } from "../AnalyticsDropdown.js";
import type { LocationAnalyticsItem } from "../FullScreenGlobe.js";
import { GlobeCanvas } from "../GlobeCanvas.js";
import { BlueprintWorkspace } from "../spatial/BlueprintWorkspace.js";
import { GraphWorkspace } from "../spatial/GraphWorkspace.js";
import { MultiChain2DGraph } from "../spatial/MultiChain2DGraph.js";
import {
  DataBenchmarksView,
  LogisticsView,
  RulingsView,
  SuppliersView,
  TariffsView,
  UploadsView,
} from "../spatial/HubSubViews.js";
import { ZoomableRouteMap } from "./ZoomableRouteMap.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  INLINE_WIDGET_META,
  type InlineWidgetKind,
} from "./widgetMeta.js";

export {
  INLINE_WIDGET_META,
  detectInlineWidgetKind,
  type InlineWidgetKind,
} from "./widgetMeta.js";

export interface InlineChatComponentCardProps {
  turnId: string;
  kind: InlineWidgetKind;
  tone: "clarity" | "telemetry";
  is3dActive: boolean;
  onActivate3d: () => void;
  onDeactivate3d: () => void;
  atlas: JurisdictionSummary[];
  byId: Map<string, JurisdictionSummary>;
  metricsById: Map<string, LocationAnalyticsItem>;
  routeStops: RouteStop[];
  previewStops: RouteStop[] | null;
  selectedProducts: ProductSpec[];
  supplyChain: SupplyChainAnalysis | null;
  supplyLoading: boolean;
  analytics: ComplianceAnalyticsData | null;
  corridorForecasts: CorridorDisruptionForecast[];
  hubOverrides: Record<string, ComponentHubOverride>;
  hasUploadedDocs: boolean;
  uploadingFiles: boolean;
  lastIngestResult: ProjectIngestResult | null;
  onSelectLocation: (loc: JurisdictionSummary) => void;
  onOverridePartHub: (partId: string, hubId: string) => void;
  onDropHubOnRoute: (hubId: string, role: RouteStop["role"]) => void;
  onPreviewRoute: (stops: RouteStop[]) => void;
  onUploadFiles: (files: File[], note?: string) => void;
  onOpenUploads: () => void;
  onAskRule: (q: string) => void;
  onOpenReport: () => void;
}

function InteractiveZoomFrame({
  title,
  children,
  onExpand,
}: {
  title: string;
  children: React.ReactNode;
  onExpand?: () => void;
}) {
  const [scale, setScale] = useState(1);
  const clamp = (v: number) => Math.max(0.85, Math.min(2.2, Math.round(v * 100) / 100));

  return (
    <div className="relative h-[340px] sm:h-[380px] w-full overflow-hidden rounded-[10px] border border-border bg-background">
      <div
        className="absolute right-2.5 top-2.5 z-30 flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-xs backdrop-blur"
        role="group"
        aria-label={`${title} zoom controls`}
      >
        <button
          type="button"
          aria-label={`Zoom out ${title}`}
          onClick={() => setScale((s) => clamp(s - 0.25))}
          disabled={scale <= 0.85}
          className="flex h-7 w-7 items-center justify-center rounded-md text-foreground hover:bg-secondary disabled:opacity-35 cursor-pointer"
        >
          <Minus size={13} />
        </button>
        <span className="min-w-[40px] text-center font-mono-code text-[11px] tabular-nums text-muted-foreground">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          aria-label={`Zoom in ${title}`}
          onClick={() => setScale((s) => clamp(s + 0.25))}
          disabled={scale >= 2.2}
          className="flex h-7 w-7 items-center justify-center rounded-md text-foreground hover:bg-secondary disabled:opacity-35 cursor-pointer"
        >
          <Plus size={13} />
        </button>
        {scale !== 1 && (
          <button
            type="button"
            aria-label={`Reset ${title} zoom`}
            onClick={() => setScale(1)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <RotateCcw size={12} />
          </button>
        )}
        {onExpand && (
          <button
            type="button"
            aria-label={`Expand ${title} fullscreen`}
            onClick={onExpand}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <Expand size={12} />
          </button>
        )}
      </div>
      <div
        className="h-full w-full transition-transform duration-150 ease-out"
        style={{
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        {children}
      </div>
    </div>
  );
}

export const InlineChatComponentCard = memo(function InlineChatComponentCard({
  kind,
  tone,
  is3dActive,
  onActivate3d,
  onDeactivate3d,
  atlas,
  byId,
  metricsById,
  routeStops,
  previewStops,
  selectedProducts,
  supplyChain,
  supplyLoading,
  analytics,
  corridorForecasts,
  hubOverrides,
  hasUploadedDocs,
  uploadingFiles,
  lastIngestResult,
  onSelectLocation,
  onOverridePartHub,
  onDropHubOnRoute,
  onPreviewRoute,
  onUploadFiles,
  onOpenUploads,
  onAskRule,
  onOpenReport,
}: InlineChatComponentCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [inView, setInView] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!is3dActive) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setInView(Boolean(entry?.isIntersecting));
      },
      { rootMargin: "120px" }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [is3dActive]);

  const filteredAnalytics = useMemo(() => {
    if (!analytics) return null;
    const hasResearch = selectedProducts.length > 0 || routeStops.length > 0;
    return filterAnalyticsForResearch(analytics, {
      products: selectedProducts,
      routeStops,
      scope: hasResearch ? "active" : "global",
    });
  }, [analytics, selectedProducts, routeStops]);

  const scorecard = useMemo(
    () =>
      buildFivePillarScorecard({
        supplyChain,
        filteredAnalytics,
        corridorForecasts,
        routeStops,
        hasUploadedDocs,
      }),
    [supplyChain, filteredAnalytics, corridorForecasts, routeStops, hasUploadedDocs]
  );

  const supports3d = kind === "globe" || kind === "blueprint" || kind === "graph";
  const meta = INLINE_WIDGET_META[kind];

  const renderInteractive3d = (isFullscreen: boolean) => {
    const paused = !isFullscreen && !inView;
    if (kind === "globe") {
      return (
        <GlobeCanvas
          atlas={atlas}
          routeStops={routeStops}
          previewStops={previewStops}
          focusLocationId={null}
          metricsById={metricsById}
          shift="none"
          paused={paused}
          onSelectLocation={onSelectLocation}
        />
      );
    }
    if (kind === "blueprint") {
      return (
        <BlueprintWorkspace
          surfaceTone={tone}
          supplyChain={selectedProducts.length > 0 ? supplyChain : null}
          loading={supplyLoading}
          isCompact={!isFullscreen}
          paused={paused}
          hubOverrides={hubOverrides}
          onOverridePartHub={onOverridePartHub}
          onLocateOrigin={(id) => {
            const loc = byId.get(id);
            if (loc) onSelectLocation(loc);
          }}
          onPreviewAlternateOrigin={(altOriginId) => {
            const nonOrigins = routeStops.filter((s) => s.role !== "origin" && s.id !== altOriginId);
            onPreviewRoute([
              { id: altOriginId, role: "origin" },
              ...(nonOrigins.length > 0 ? nonOrigins : [{ id: "nyc", role: "sell" as const }]),
            ]);
          }}
          onAskAboutPart={onAskRule}
        />
      );
    }
    if (kind === "graph") {
      return (
        <GraphWorkspace
          loading={supplyLoading}
          onOpenResearch={() => onDeactivate3d()}
          supplyChain={selectedProducts.length > 0 ? supplyChain : null}
          routeStops={routeStops}
          previewStops={previewStops}
          byId={byId}
          metricsById={metricsById}
          isCompact={!isFullscreen}
          paused={paused}
          hubOverrides={hubOverrides}
          onOverridePartHub={onOverridePartHub}
          onDropHubOnRoute={onDropHubOnRoute}
          onLocateOrigin={(id) => {
            const loc = byId.get(id);
            if (loc) onSelectLocation(loc);
          }}
          onAskAboutNode={onAskRule}
        />
      );
    }
    return null;
  };

  return (
    <section
      ref={sentinelRef}
      data-hub-tone={tone}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-baseline gap-2 min-w-0">
          <h3 className="m-0 text-sm font-semibold text-foreground">{meta.label}</h3>
          <span className="font-mono-code text-xs text-muted-foreground">
            {selectedProducts.length > 0 ? selectedProducts.map((p) => p.name).join(" · ") : meta.shortDesc}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {supports3d && (
            <div
              role="group"
              aria-label={`${meta.label} display mode`}
              className="inline-flex items-center rounded-lg border border-border bg-secondary/60 p-0.5"
            >
              <button
                type="button"
                aria-pressed={!is3dActive}
                onClick={onDeactivate3d}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  !is3dActive
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {kind === "blueprint" ? "Parts List" : kind === "graph" ? "2D Flow" : "2D Map"}
              </button>
              <button
                type="button"
                aria-pressed={is3dActive}
                onClick={onActivate3d}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  is3dActive
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Interactive 3D
              </button>
            </div>
          )}
          {supports3d && (
            <button
              type="button"
              aria-label={`Open ${meta.label} fullscreen`}
              onClick={() => setExpanded(true)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <Expand size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="p-3 sm:p-4">
        {kind === "risk" && (
          <div className="grid gap-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {scorecard.map((pillar) => {
                const elevated = pillar.riskLevel === "Elevated";
                return (
                  <div
                    key={pillar.key}
                    className={`rounded-lg border p-3 grid gap-1 ${
                      elevated
                        ? "border-destructive/45 bg-destructive/10"
                        : "border-border bg-background"
                    }`}
                  >
                    <span className="text-xs font-medium text-muted-foreground">{pillar.label}</span>
                    <span
                      className={`font-mono-code text-lg font-semibold tabular-nums ${
                        elevated ? "text-destructive" : "text-foreground"
                      }`}
                    >
                      {pillar.score == null ? "—" : pillar.score}
                    </span>
                    <span className="text-xs text-muted-foreground">{pillar.directionLabel}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                {selectedProducts.length === 0
                  ? "Ask about a product and route to populate live scores."
                  : hasUploadedDocs
                    ? "Includes your uploaded factory files and live official feeds."
                    : "Official feeds active — upload BOM/certificates to verify suppliers."}
              </span>
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
              >
                <FileDown size={13} />
                <span>Printable PDF</span>
              </button>
            </div>
          </div>
        )}

        {kind === "globe" &&
          (is3dActive ? (
            <InteractiveZoomFrame title="3D Globe" onExpand={() => setExpanded(true)}>
              {renderInteractive3d(false)}
            </InteractiveZoomFrame>
          ) : (
            <ZoomableRouteMap
              routeStops={routeStops}
              byId={byId}
              previewStops={previewStops}
              tone={tone}
              onSelectLocation={onSelectLocation}
            />
          ))}

        {kind === "blueprint" &&
          (is3dActive ? (
            <InteractiveZoomFrame title="3D Blueprint" onExpand={() => setExpanded(true)}>
              {renderInteractive3d(false)}
            </InteractiveZoomFrame>
          ) : supplyChain && supplyChain.components.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {supplyChain.components.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() =>
                    onAskRule(
                      `Explain sourcing, tariffs, and compliance rules for ${comp.component} (${comp.primaryOriginName})`
                    )
                  }
                  className="rounded-lg border border-border bg-background p-3 text-left hover:bg-secondary cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{comp.component}</span>
                    <span className="font-mono-code text-xs text-muted-foreground">
                      {comp.primaryTariffPct !== undefined ? `${comp.primaryTariffPct}%` : "TBD"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {comp.primaryOriginName}
                    {comp.hs6Code ? ` · ${comp.hs6Code}` : ""}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="m-0 rounded-lg border border-border bg-background p-4 text-xs text-muted-foreground">
              {supplyLoading
                ? "Loading live component breakdown..."
                : "No product blueprint loaded yet. Ask about a product or upload a parts list to generate parts."}
            </p>
          ))}

        {kind === "graph" &&
          (is3dActive ? (
            <InteractiveZoomFrame title="3D Supply Network" onExpand={() => setExpanded(true)}>
              {renderInteractive3d(false)}
            </InteractiveZoomFrame>
          ) : supplyChain && supplyChain.components.length > 0 ? (
            <div className="h-[340px] w-full overflow-hidden rounded-[10px] border border-border">
              <MultiChain2DGraph
                supplyChain={supplyChain}
                routeStops={routeStops}
                byId={byId}
                metricsById={metricsById}
                hubOverrides={hubOverrides}
                compact
                onSelectNodeAsk={onAskRule}
                onLocateOrigin={(id) => {
                  const loc = byId.get(id);
                  if (loc) onSelectLocation(loc);
                }}
              />
            </div>
          ) : (
            <p className="m-0 rounded-lg border border-border bg-background p-4 text-xs text-muted-foreground">
              {supplyLoading
                ? "Loading supply network..."
                : "Ask about a product and route first to render the 5-stage supply network."}
            </p>
          ))}

        {kind === "suppliers" && (
          <SuppliersView
            supplyChain={selectedProducts.length > 0 ? supplyChain : null}
            routeStops={routeStops}
            hasUploadedDocs={hasUploadedDocs}
            onOpenUploads={onOpenUploads}
            onAskRule={onAskRule}
          />
        )}

        {kind === "tariffs" && (
          <TariffsView
            supplyChain={selectedProducts.length > 0 ? supplyChain : null}
            routeStops={routeStops}
            onAskRule={onAskRule}
          />
        )}

        {kind === "rulings" && (
          <RulingsView
            analytics={analytics}
            activeProducts={selectedProducts}
            onAskRule={onAskRule}
          />
        )}

        {kind === "logistics" && (
          <LogisticsView routeStops={routeStops} onAskRule={onAskRule} />
        )}

        {kind === "uploads" && (
          <UploadsView
            hasUploadedDocs={hasUploadedDocs}
            uploadingFiles={uploadingFiles}
            onUploadFiles={onUploadFiles}
            lastIngestResult={lastIngestResult}
            onAskRule={onAskRule}
          />
        )}

        {kind === "benchmarks" && (
          <DataBenchmarksView
            onAskRule={onAskRule}
            audienceMode={tone === "clarity" ? "friendly" : "technical"}
          />
        )}
      </div>

      {/* Fullscreen Expand Dialog */}
      {supports3d && (
        <Dialog open={expanded} onOpenChange={setExpanded}>
          <DialogContent className="max-w-6xl h-[82vh] bg-card border-border text-foreground flex flex-col p-4">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-foreground">
                {meta.label}
              </DialogTitle>
            </DialogHeader>
            <div className="relative flex-1 min-h-0 overflow-hidden rounded-lg border border-border">
              {kind === "globe" && !is3dActive ? (
                <ZoomableRouteMap
                  routeStops={routeStops}
                  byId={byId}
                  previewStops={previewStops}
                  tone={tone}
                  onSelectLocation={onSelectLocation}
                />
              ) : (
                renderInteractive3d(true)
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
});
