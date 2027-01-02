import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Expand, FileDown, Minus, Plus, RotateCcw, X } from "lucide-react";
import type { CorridorDisruptionForecast } from "../../../server/dataModel.js";
import type { ProjectIngestResult } from "../../../server/projectIngest.js";
import type { ComponentOriginItem, SupplyChainAnalysis } from "../../../server/supplyChainEngine.js";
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
import { GraphWorkspace, type EmbeddedGraphNode } from "../spatial/GraphWorkspace.js";
import { MultiChain2DGraph } from "../spatial/MultiChain2DGraph.js";
import {
  DataBenchmarksView,
  LogisticsView,
  RulingsView,
  SuppliersView,
  TariffsView,
  UploadsView,
} from "../spatial/HubSubViews.js";
import {
  corridorSeverityColor,
  formatCorridorLabel,
  ZoomableRouteMap,
} from "./ZoomableRouteMap.js";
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
  defaultCollapsed?: boolean;
  onClose?: () => void;
}

function clampScale(v: number) {
  return Math.max(0.85, Math.min(2.2, Math.round(v * 100) / 100));
}

function InteractiveZoomFrame({
  scale,
  children,
}: {
  scale: number;
  children: React.ReactNode;
}) {
  return (
    <div className="relative h-[340px] sm:h-[380px] w-full overflow-hidden rounded-[10px] border border-border bg-background">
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
  defaultCollapsed = false,
  onClose,
}: InlineChatComponentCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [scale3d, setScale3d] = useState(1);
  const [closeInspectorSeq, setCloseInspectorSeq] = useState(0);
  const [selectedPart, setSelectedPart] = useState<ComponentOriginItem | null>(null);
  const [selectedPartTab, setSelectedPartTab] = useState<"parts" | "assembly">("parts");
  const [selectedNode, setSelectedNode] = useState<EmbeddedGraphNode | null>(null);
  const [detailFlashKey, setDetailFlashKey] = useState(0);
  const [inView, setInView] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const detailCardRef = useRef<HTMLDivElement | null>(null);

  const exitFocusToChat = (action: () => void, mode: "chat" | "detail") => {
    setExpanded(false);
    action();
    if (mode === "detail") {
      setDetailFlashKey((k) => k + 1);
      window.setTimeout(() => {
        detailCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 160);
    }
  };

  useEffect(() => {
    setSelectedPart(null);
    setSelectedNode(null);
    setScale3d(1);
  }, [kind]);

  useEffect(() => {
    if (!is3dActive || collapsed) return;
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
  }, [is3dActive, collapsed]);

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
    const handleLocation = (loc: JurisdictionSummary) => {
      if (isFullscreen) exitFocusToChat(() => onSelectLocation(loc), "chat");
      else onSelectLocation(loc);
    };
    const handleAsk = (q: string) => {
      if (isFullscreen) exitFocusToChat(() => onAskRule(q), "chat");
      else onAskRule(q);
    };
    if (kind === "globe") {
      return (
        <div className="flex h-full w-full flex-col">
          <div className={isFullscreen ? "relative min-h-0 flex-1" : "relative"}>
            <GlobeCanvas
              embedded
              atlas={atlas}
              routeStops={routeStops}
              previewStops={previewStops}
              focusLocationId={null}
              metricsById={metricsById}
              shift="none"
              paused={paused}
              onSelectLocation={handleLocation}
            />
          </div>
          {isFullscreen && routeStops.length === 0 && corridorForecasts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-card px-4 py-2.5">
              {[...corridorForecasts]
                .sort((a, b) => b.disruptionProb30d - a.disruptionProb30d)
                .map((corridor) => {
                  const label = formatCorridorLabel(corridor.corridorId);
                  const pct = Math.round(corridor.disruptionProb30d * 100);
                  const color = corridorSeverityColor(
                    corridor.disruptionProb30d,
                    tone === "telemetry"
                  );
                  return (
                    <button
                      key={`fs-corridor-${corridor.corridorId}`}
                      type="button"
                      onClick={() =>
                        handleAsk(
                          `Analyze current shipping disruption risk, rerouting options, and affected hardware supply chains for the ${label} corridor (30-day forecast ${pct}%).`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                    >
                      <span
                        className="h-2 w-2 rounded-sm shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span>{label}</span>
                      <span className="font-mono-code text-[11px] text-muted-foreground">
                        {pct}%
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      );
    }
    if (kind === "blueprint") {
      return (
        <BlueprintWorkspace
          embedded
          surfaceTone={tone}
          supplyChain={selectedProducts.length > 0 ? supplyChain : null}
          loading={supplyLoading}
          isCompact={!isFullscreen}
          paused={paused}
          hubOverrides={hubOverrides}
          closeInspectorSeq={closeInspectorSeq}
          onInlineSelectPart={(comp, tab) => {
            if (isFullscreen) {
              if (!comp) return;
              exitFocusToChat(() => {
                setSelectedPart(comp);
                setSelectedPartTab(tab);
              }, "detail");
            } else {
              setSelectedPart(comp);
              setSelectedPartTab(tab);
            }
          }}
          onOverridePartHub={onOverridePartHub}
          onLocateOrigin={(id) => {
            const loc = byId.get(id);
            if (loc) handleLocation(loc);
          }}
          onPreviewAlternateOrigin={(altOriginId) => {
            const nonOrigins = routeStops.filter((s) => s.role !== "origin" && s.id !== altOriginId);
            onPreviewRoute([
              { id: altOriginId, role: "origin" },
              ...(nonOrigins.length > 0 ? nonOrigins : [{ id: "nyc", role: "sell" as const }]),
            ]);
          }}
          onAskAboutPart={handleAsk}
        />
      );
    }
    if (kind === "graph") {
      return (
        <GraphWorkspace
          embedded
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
          closeInspectorSeq={closeInspectorSeq}
          onInlineSelectNode={(node) => {
            if (isFullscreen) {
              if (!node) return;
              exitFocusToChat(() => setSelectedNode(node), "detail");
            } else {
              setSelectedNode(node);
            }
          }}
          onOverridePartHub={onOverridePartHub}
          onDropHubOnRoute={onDropHubOnRoute}
          onLocateOrigin={(id) => {
            const loc = byId.get(id);
            if (loc) handleLocation(loc);
          }}
          onAskAboutNode={handleAsk}
        />
      );
    }
    return null;
  };

  const assemblySteps = supplyChain?.assemblySteps ?? [];
  const activePartOverride = selectedPart ? hubOverrides[selectedPart.id] : undefined;

  return (
    <section
      ref={sentinelRef}
      data-hub-tone={tone}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Card Header (Collapsible Dropdown + Docked 3D Controls) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 ${
          collapsed ? "" : "border-b border-border"
        }`}
      >
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
          className="flex min-w-[140px] flex-1 items-center gap-2 text-left cursor-pointer border-0 bg-transparent p-0"
        >
          {collapsed ? (
            <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
          )}
          <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">{meta.label}</span>
          <span className="hidden sm:inline min-w-0 truncate font-mono-code text-xs text-muted-foreground">
            {selectedProducts.length > 0 ? selectedProducts.map((p) => p.name).join(" · ") : meta.shortDesc}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {supports3d && !collapsed && (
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
          {supports3d && is3dActive && !collapsed && (
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-secondary/60 p-0.5"
              role="group"
              aria-label={`${meta.label} zoom controls`}
            >
              <button
                type="button"
                aria-label={`Zoom out ${meta.label}`}
                onClick={() => setScale3d((s) => clampScale(s - 0.25))}
                disabled={scale3d <= 0.85}
                className="flex h-6 w-6 items-center justify-center rounded-md text-foreground hover:bg-card disabled:opacity-35 cursor-pointer"
              >
                <Minus size={12} />
              </button>
              <span className="min-w-[38px] text-center font-mono-code text-[11px] tabular-nums text-muted-foreground">
                {Math.round(scale3d * 100)}%
              </span>
              <button
                type="button"
                aria-label={`Zoom in ${meta.label}`}
                onClick={() => setScale3d((s) => clampScale(s + 0.25))}
                disabled={scale3d >= 2.2}
                className="flex h-6 w-6 items-center justify-center rounded-md text-foreground hover:bg-card disabled:opacity-35 cursor-pointer"
              >
                <Plus size={12} />
              </button>
              {scale3d !== 1 && (
                <button
                  type="button"
                  aria-label={`Reset ${meta.label} zoom`}
                  onClick={() => setScale3d(1)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer"
                >
                  <RotateCcw size={11} />
                </button>
              )}
            </div>
          )}
          {!collapsed && (
            <button
              type="button"
              aria-label={`Open ${meta.label} fullscreen`}
              onClick={() => setExpanded(true)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <Expand size={13} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              aria-label={`Close ${meta.label}`}
              onClick={onClose}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Card Body */}
      {!collapsed && (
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
            <div className="grid gap-2.5">
              <InteractiveZoomFrame scale={scale3d}>
                {renderInteractive3d(false)}
              </InteractiveZoomFrame>
              {routeStops.length === 0 && corridorForecasts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background p-2">
                  {[...corridorForecasts]
                    .sort((a, b) => b.disruptionProb30d - a.disruptionProb30d)
                    .map((corridor) => {
                      const label = formatCorridorLabel(corridor.corridorId);
                      const pct = Math.round(corridor.disruptionProb30d * 100);
                      const color = corridorSeverityColor(
                        corridor.disruptionProb30d,
                        tone === "telemetry"
                      );
                      return (
                        <button
                          key={`inline-corridor-${corridor.corridorId}`}
                          type="button"
                          onClick={() =>
                            onAskRule(
                              `Analyze current shipping disruption risk, rerouting options, and affected hardware supply chains for the ${label} corridor (30-day forecast ${pct}%).`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                        >
                          <span
                            className="h-2 w-2 rounded-sm shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span>{label}</span>
                          <span className="font-mono-code text-[11px] text-muted-foreground">
                            {pct}%
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          ) : (
            <ZoomableRouteMap
              hideExpand
              routeStops={routeStops}
              byId={byId}
              previewStops={previewStops}
              corridorForecasts={corridorForecasts}
              tone={tone}
              onSelectLocation={onSelectLocation}
              onAskCorridor={onAskRule}
            />
          ))}

        {kind === "blueprint" &&
          (is3dActive ? (
            <div>
              <InteractiveZoomFrame scale={scale3d}>
                {renderInteractive3d(false)}
              </InteractiveZoomFrame>
              {selectedPart && selectedPartTab === "parts" && (
                <div
                  key={`part-${selectedPart.id}-${detailFlashKey}`}
                  ref={detailCardRef}
                  className={`mt-3 rounded-lg border border-border bg-background p-3.5 grid gap-2.5 ${
                    detailFlashKey > 0 ? "chat-return-flash" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="m-0 text-sm font-semibold text-foreground">
                        {selectedPart.component}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {selectedPart.hs6Code && (
                          <span className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono-code text-foreground">
                            HS {selectedPart.hs6Code}
                          </span>
                        )}
                        {selectedPart.primaryTariffSource === "verified_official" && (
                          <span className="rounded border border-border bg-secondary px-1.5 py-0.5 text-foreground">
                            Verified Official
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Close part details"
                      onClick={() => {
                        setSelectedPart(null);
                        setCloseInspectorSeq((n) => n + 1);
                      }}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-md border border-border bg-card p-2.5">
                      <div className="text-[11px] text-muted-foreground">Primary hub</div>
                      <div className="mt-0.5 text-xs font-semibold text-foreground">
                        {activePartOverride ? `${activePartOverride.hubName} (Override)` : selectedPart.primaryOriginName}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card p-2.5">
                      <div className="text-[11px] text-muted-foreground">Tariff rate</div>
                      <div className="mt-0.5 font-mono-code text-xs font-semibold text-foreground">
                        {activePartOverride
                          ? `~${activePartOverride.tariffPct}%`
                          : selectedPart.primaryTariffSource === "verified_official"
                            ? `${selectedPart.primaryTariffPct}%`
                            : `~${selectedPart.primaryTariffPct}%`}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-card p-2.5">
                      <div className="text-[11px] text-muted-foreground">Raw inputs</div>
                      <div className="mt-0.5 font-mono-code text-xs font-semibold text-foreground">
                        {selectedPart.rawMaterials.length}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    {selectedPart.alternateOriginId && selectedPart.alternateOriginName ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOverridePartHub(selectedPart.id, selectedPart.alternateOriginId)
                        }
                        className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                      >
                        Compare {selectedPart.alternateOriginName} (~{selectedPart.alternateTariffPct}%)
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAskRule(
                          `Explain sourcing, tariffs, and compliance rules for ${selectedPart.component} (${selectedPart.primaryOriginName})`
                        )
                      }
                      className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
                    >
                      Ask about this part
                    </button>
                  </div>
                </div>
              )}
              {selectedPartTab === "assembly" && selectedPart && (
                <div
                  key={`asm-${detailFlashKey}`}
                  ref={detailCardRef}
                  className={`mt-3 rounded-lg border border-border bg-background p-3.5 grid gap-2 ${
                    detailFlashKey > 0 ? "chat-return-flash" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="m-0 text-sm font-semibold text-foreground">
                      Assembly Steps ({assemblySteps.length})
                    </h4>
                    <button
                      type="button"
                      aria-label="Close assembly steps"
                      onClick={() => {
                        setSelectedPart(null);
                        setCloseInspectorSeq((n) => n + 1);
                      }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {assemblySteps.length > 0 ? (
                    <ol className="m-0 pl-5 grid gap-1.5 text-xs text-foreground">
                      {assemblySteps.map((st) => (
                        <li key={st.step}>
                          <strong>{st.title}</strong> ({st.locationName}) — {st.detail}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="m-0 text-xs text-muted-foreground">No assembly steps loaded yet.</p>
                  )}
                </div>
              )}
            </div>
          ) : supplyLoading ? (
            <p className="m-0 rounded-lg border border-border bg-background p-4 text-xs text-muted-foreground">
              Loading parts...
            </p>
          ) : supplyChain && supplyChain.components.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {supplyChain.components.map((comp) => {
                const ov = hubOverrides[comp.id];
                const originLabel = ov ? `${ov.hubName} (Override)` : comp.primaryOriginName;
                const tariffLabel = ov
                  ? `~${ov.tariffPct}%`
                  : comp.primaryTariffPct !== undefined
                    ? `${comp.primaryTariffPct}%`
                    : "TBD";
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() =>
                      onAskRule(
                        `Explain sourcing, tariffs, and compliance rules for ${comp.component} (${ov?.hubName ?? comp.primaryOriginName})`
                      )
                    }
                    className="rounded-lg border border-border bg-background p-3 text-left hover:bg-secondary cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{comp.component}</span>
                      <span className="font-mono-code text-xs text-muted-foreground">
                        {tariffLabel}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {originLabel}
                      {comp.hs6Code ? ` · ${comp.hs6Code}` : ""}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="m-0 rounded-lg border border-border bg-background p-4 text-xs text-muted-foreground">
              No blueprint loaded yet.
            </p>
          ))}

        {kind === "graph" && (
          <div>
            {is3dActive ? (
              <InteractiveZoomFrame scale={scale3d}>
                {renderInteractive3d(false)}
              </InteractiveZoomFrame>
            ) : supplyChain && supplyChain.components.length > 0 ? (
              <div className="h-[400px] sm:h-[440px] w-full overflow-hidden rounded-[10px] border border-border">
                <MultiChain2DGraph
                  supplyChain={supplyChain}
                  routeStops={routeStops}
                  byId={byId}
                  metricsById={metricsById}
                  hubOverrides={hubOverrides}
                  compact
                  tone={tone}
                  onSelectNodeAsk={onAskRule}
                  onFocusNode={(picked) => {
                    const comp = supplyChain.components.find((c) => c.id === picked.id);
                    setSelectedNode({
                      id: picked.id,
                      label: picked.label,
                      kind: "component",
                      originId: picked.originId,
                      tariffPct: comp?.primaryTariffPct,
                      note: comp?.differenceSummary ?? comp?.shareNote,
                      risk: comp ? `${comp.rawMaterials.length} raw inputs` : undefined,
                    });
                    setDetailFlashKey((k) => k + 1);
                  }}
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
            )}
            {selectedNode && (
              <div
                key={`node-${selectedNode.id}-${detailFlashKey}`}
                ref={detailCardRef}
                className={`mt-3 rounded-lg border border-border bg-background p-3.5 grid gap-2 ${
                  detailFlashKey > 0 ? "chat-return-flash" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="m-0 text-sm font-semibold text-foreground">
                      {selectedNode.label}
                    </h4>
                    <span className="mt-0.5 inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {selectedNode.roleLabel ?? selectedNode.kind}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close node details"
                    onClick={() => {
                      setSelectedNode(null);
                      setCloseInspectorSeq((n) => n + 1);
                    }}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
                {(selectedNode.score != null || selectedNode.tariffPct != null || selectedNode.risk) && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {selectedNode.score != null && (
                      <div className="rounded-md border border-border bg-card p-2.5">
                        <div className="text-[11px] text-muted-foreground">Hub score</div>
                        <div className="mt-0.5 font-mono-code text-xs font-semibold text-foreground">
                          {selectedNode.score}/100
                        </div>
                      </div>
                    )}
                    {selectedNode.tariffPct != null && (
                      <div className="rounded-md border border-border bg-card p-2.5">
                        <div className="text-[11px] text-muted-foreground">Est. tariff</div>
                        <div className="mt-0.5 font-mono-code text-xs font-semibold text-foreground">
                          ~{selectedNode.tariffPct}%
                        </div>
                      </div>
                    )}
                    {selectedNode.risk && (
                      <div className="rounded-md border border-border bg-card p-2.5">
                        <div className="text-[11px] text-muted-foreground">Risk / inputs</div>
                        <div className="mt-0.5 text-xs font-semibold text-foreground">
                          {selectedNode.risk}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {selectedNode.note && (
                  <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                    {selectedNode.note}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onAskRule(`Explain supply chain risk and rules for ${selectedNode.label}`)
                    }
                    className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
                  >
                    Ask about this node
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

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
      )}

      {/* Fullscreen Expand Dialog (available for all 10 inline components) */}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          data-hub-tone={tone}
          className="max-w-6xl h-[85vh] w-[96vw] bg-card border-border text-foreground flex flex-col p-4"
        >
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-foreground">
              {meta.label}
            </DialogTitle>
          </DialogHeader>
          <div className="relative flex-1 min-h-0 overflow-auto rounded-lg border border-border">
            {kind === "globe" && !is3dActive ? (
              <ZoomableRouteMap
                hideExpand
                routeStops={routeStops}
                byId={byId}
                previewStops={previewStops}
                tone={tone}
                onSelectLocation={(loc) =>
                  exitFocusToChat(() => onSelectLocation(loc), "chat")
                }
              />
            ) : kind === "graph" && !is3dActive && supplyChain && supplyChain.components.length > 0 ? (
              <div className="h-full min-h-[420px] w-full">
                <MultiChain2DGraph
                  supplyChain={supplyChain}
                  routeStops={routeStops}
                  byId={byId}
                  metricsById={metricsById}
                  hubOverrides={hubOverrides}
                  tone={tone}
                  onSelectNodeAsk={(q) =>
                    exitFocusToChat(() => onAskRule(q), "chat")
                  }
                  onFocusNode={(picked) => {
                    const comp = supplyChain.components.find((c) => c.id === picked.id);
                    exitFocusToChat(() => {
                      setSelectedNode({
                        id: picked.id,
                        label: picked.label,
                        kind: "component",
                        originId: picked.originId,
                        tariffPct: comp?.primaryTariffPct,
                        note: comp?.differenceSummary ?? comp?.shareNote,
                        risk: comp ? `${comp.rawMaterials.length} raw inputs` : undefined,
                      });
                    }, "detail");
                  }}
                  onLocateOrigin={(id) => {
                    const loc = byId.get(id);
                    if (loc) exitFocusToChat(() => onSelectLocation(loc), "chat");
                  }}
                />
              </div>
            ) : supports3d && is3dActive ? (
              renderInteractive3d(true)
            ) : (
              <div className="p-4">
                {kind === "risk" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                    {scorecard.map((pillar) => (
                      <div key={pillar.key} className="rounded-lg border border-border bg-background p-3 grid gap-1">
                        <span className="text-xs font-medium text-muted-foreground">{pillar.label}</span>
                        <span className="font-mono-code text-lg font-semibold text-foreground">
                          {pillar.score == null ? "—" : pillar.score}
                        </span>
                        <span className="text-xs text-muted-foreground">{pillar.directionLabel}</span>
                      </div>
                    ))}
                  </div>
                )}
                {kind === "blueprint" && supplyChain && supplyChain.components.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {supplyChain.components.map((comp) => (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() =>
                          exitFocusToChat(
                            () =>
                              onAskRule(
                                `Explain sourcing, tariffs, and compliance rules for ${comp.component} (${comp.primaryOriginName})`
                              ),
                            "chat"
                          )
                        }
                        className="rounded-lg border border-border bg-background p-3 text-left hover:bg-secondary cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{comp.component}</span>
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
                )}
                {kind === "suppliers" && (
                  <SuppliersView
                    supplyChain={selectedProducts.length > 0 ? supplyChain : null}
                    routeStops={routeStops}
                    hasUploadedDocs={hasUploadedDocs}
                    onOpenUploads={() => {
                      setExpanded(false);
                      onOpenUploads();
                    }}
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                  />
                )}
                {kind === "tariffs" && (
                  <TariffsView
                    supplyChain={selectedProducts.length > 0 ? supplyChain : null}
                    routeStops={routeStops}
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                  />
                )}
                {kind === "rulings" && (
                  <RulingsView
                    analytics={analytics}
                    activeProducts={selectedProducts}
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                  />
                )}
                {kind === "logistics" && (
                  <LogisticsView
                    routeStops={routeStops}
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                  />
                )}
                {kind === "uploads" && (
                  <UploadsView
                    hasUploadedDocs={hasUploadedDocs}
                    uploadingFiles={uploadingFiles}
                    onUploadFiles={onUploadFiles}
                    lastIngestResult={lastIngestResult}
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                  />
                )}
                {kind === "benchmarks" && (
                  <DataBenchmarksView
                    onAskRule={(q) => {
                      setExpanded(false);
                      onAskRule(q);
                    }}
                    audienceMode={tone === "clarity" ? "friendly" : "technical"}
                  />
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
});
