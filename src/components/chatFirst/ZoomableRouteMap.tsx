import { useMemo, useRef, useState } from "react";
import {
  geoGraticule10,
  geoInterpolate,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { Expand, Minus, Plus, RotateCcw } from "lucide-react";
import type { CorridorDisruptionForecast } from "../../../server/dataModel.js";
import type { JurisdictionSummary, RouteStop, RouteStopRole } from "../../../server/types.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MAP_W = 720;
const MAP_H = 340;

const ROLE_META: Record<RouteStopRole, { label: string; colorLight: string; colorDark: string }> = {
  origin: { label: "Made", colorLight: "#15368A", colorDark: "#78D5E3" },
  assemble: { label: "Assemble", colorLight: "#4338CA", colorDark: "#818CF8" },
  transit: { label: "Transit", colorLight: "#B45309", colorDark: "#FBBF24" },
  use: { label: "Use", colorLight: "#0F766E", colorDark: "#34D399" },
  sell: { label: "Sell", colorLight: "#E64528", colorDark: "#E53935" },
};

const projection = geoNaturalEarth1()
  .rotate([-160, 0])
  .fitExtent(
    [
      [12, 16],
      [MAP_W - 12, MAP_H - 16],
    ],
    { type: "Sphere" } as GeoPermissibleObjects
  );

const pathGenerator = geoPath(projection);

let cachedLandPath: string | null = null;
let cachedGraticulePath: string | null = null;

function getLandPath(): string {
  if (cachedLandPath !== null) return cachedLandPath;
  try {
    const topo = worldAtlas as unknown as {
      objects: { land?: unknown; countries?: unknown };
    };
    const obj = topo.objects.land ?? topo.objects.countries;
    const fc = feature(topo as never, obj as never) as unknown as GeoPermissibleObjects;
    cachedLandPath = pathGenerator(fc) ?? "";
  } catch {
    cachedLandPath = "";
  }
  return cachedLandPath;
}

function getGraticulePath(): string {
  if (cachedGraticulePath !== null) return cachedGraticulePath;
  try {
    cachedGraticulePath = pathGenerator(geoGraticule10()) ?? "";
  } catch {
    cachedGraticulePath = "";
  }
  return cachedGraticulePath;
}

function buildArcPath(from: JurisdictionSummary, to: JurisdictionSummary): string {
  const interp = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
  const segments: string[] = [];
  let prevX: number | null = null;
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const pt = projection(interp(i / steps));
    if (!pt) continue;
    const [x, y] = pt;
    const jump = prevX !== null && Math.abs(x - prevX) > MAP_W * 0.45;
    segments.push(`${i === 0 || jump ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    prevX = x;
  }
  return segments.join(" ");
}

function computeLegs(
  resolved: Array<{ stop: RouteStop; loc: JurisdictionSummary }>
): Array<{ from: JurisdictionSummary; to: JurisdictionSummary; role: RouteStopRole }> {
  if (resolved.length < 2) return [];
  const origins = resolved.filter((s) => s.stop.role === "origin");
  const mids = resolved.filter((s) => s.stop.role === "assemble" || s.stop.role === "transit");
  const dests = resolved.filter((s) => s.stop.role === "use" || s.stop.role === "sell");

  const out: Array<{ from: JurisdictionSummary; to: JurisdictionSummary; role: RouteStopRole }> = [];
  if (origins.length > 0 && dests.length > 0) {
    if (mids.length === 0) {
      for (const d of dests) out.push({ from: origins[0].loc, to: d.loc, role: d.stop.role });
      return out;
    }
    out.push({ from: origins[0].loc, to: mids[0].loc, role: mids[0].stop.role });
    for (let i = 0; i < mids.length - 1; i++) {
      out.push({ from: mids[i].loc, to: mids[i + 1].loc, role: mids[i + 1].stop.role });
    }
    for (const d of dests) {
      out.push({ from: mids[mids.length - 1].loc, to: d.loc, role: d.stop.role });
    }
    return out;
  }
  for (let i = 0; i < resolved.length - 1; i++) {
    out.push({ from: resolved[i].loc, to: resolved[i + 1].loc, role: resolved[i + 1].stop.role });
  }
  return out;
}

interface PositionedStop {
  stop: RouteStop;
  loc: JurisdictionSummary;
  xPct: number;
  yPct: number;
  labelYPct: number;
  alignRight: boolean;
}

export const CORRIDOR_META: Record<string, { label: string; coords: [number, number] }> = {
  red_sea_suez: { label: "Red Sea / Suez", coords: [32.55, 29.97] },
  taiwan_strait: { label: "Taiwan Strait", coords: [119.5, 24.0] },
  panama_canal: { label: "Panama Canal", coords: [-79.9, 9.08] },
  strait_of_hormuz: { label: "Strait of Hormuz", coords: [56.25, 26.57] },
  bab_el_mandeb: { label: "Bab el-Mandeb", coords: [43.33, 12.58] },
  strait_of_malacca: { label: "Strait of Malacca", coords: [100.3, 4.2] },
};

const KEY_GLOBAL_HUB_IDS = [
  "cn",
  "vn",
  "tw",
  "jp",
  "sg",
  "de",
  "nl",
  "ae",
  "mx",
  "ca",
  "nyc",
  "london",
];

const QUICK_HUB_CHIP_IDS = ["cn", "vn", "tw", "sg", "de", "nyc"];

export function formatCorridorLabel(corridorId: string): string {
  const known = CORRIDOR_META[corridorId];
  if (known) return known.label;
  return corridorId
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function corridorSeverityColor(prob: number, isDark: boolean): string {
  if (prob >= 0.35) return isDark ? "#E53935" : "#DC2626";
  if (prob >= 0.15) return isDark ? "#FBBF24" : "#D97706";
  return isDark ? "#78D5E3" : "#15368A";
}

export interface ZoomableRouteMapProps {
  routeStops: RouteStop[];
  byId: Map<string, JurisdictionSummary>;
  previewStops?: RouteStop[] | null;
  corridorForecasts?: CorridorDisruptionForecast[];
  tone?: "clarity" | "telemetry";
  printMode?: boolean;
  hideExpand?: boolean;
  onSelectLocation?: (loc: JurisdictionSummary) => void;
  onAskCorridor?: (prompt: string) => void;
}

function MapViewport({
  routeStops,
  byId,
  previewStops,
  corridorForecasts,
  tone = "clarity",
  printMode = false,
  allowWheelZoom = false,
  onSelectLocation,
  onAskCorridor,
  onOpenExpand,
}: ZoomableRouteMapProps & {
  allowWheelZoom?: boolean;
  onOpenExpand?: () => void;
}) {
  const isDark = !printMode && tone === "telemetry";
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  const landPath = useMemo(() => getLandPath(), []);
  const gratPath = useMemo(() => getGraticulePath(), []);

  const resolvedStops = useMemo(() => {
    const out: Array<{ stop: RouteStop; loc: JurisdictionSummary }> = [];
    for (const stop of routeStops) {
      const loc = byId.get(stop.id);
      if (loc) out.push({ stop, loc });
    }
    return out;
  }, [routeStops, byId]);

  const resolvedPreview = useMemo(() => {
    if (!previewStops || previewStops.length === 0) return [];
    const out: Array<{ stop: RouteStop; loc: JurisdictionSummary }> = [];
    for (const stop of previewStops) {
      const loc = byId.get(stop.id);
      if (loc) out.push({ stop, loc });
    }
    return out;
  }, [previewStops, byId]);

  const legs = useMemo(() => computeLegs(resolvedStops), [resolvedStops]);
  const previewLegs = useMemo(() => computeLegs(resolvedPreview), [resolvedPreview]);

  const sortedCorridors = useMemo(() => {
    if (!corridorForecasts || corridorForecasts.length === 0) return [];
    return [...corridorForecasts].sort((a, b) => b.disruptionProb30d - a.disruptionProb30d);
  }, [corridorForecasts]);

  const showGlobalDiscovery =
    resolvedStops.length === 0 &&
    !printMode &&
    (sortedCorridors.length > 0 || Boolean(onSelectLocation));

  const globalHubMarkers = useMemo(() => {
    if (!showGlobalDiscovery) return [];
    const out: Array<{ loc: JurisdictionSummary; xPct: number; yPct: number }> = [];
    for (const id of KEY_GLOBAL_HUB_IDS) {
      const loc = byId.get(id);
      if (!loc) continue;
      const pt = projection([loc.lon, loc.lat]);
      if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
      out.push({ loc, xPct: (pt[0] / MAP_W) * 100, yPct: (pt[1] / MAP_H) * 100 });
    }
    return out;
  }, [showGlobalDiscovery, byId]);

  const corridorMarkers = useMemo(() => {
    if (!showGlobalDiscovery || sortedCorridors.length === 0) return [];
    const out: Array<{
      corridor: CorridorDisruptionForecast;
      label: string;
      xPct: number;
      yPct: number;
    }> = [];
    for (const corridor of sortedCorridors) {
      const meta = CORRIDOR_META[corridor.corridorId];
      if (!meta) continue;
      const pt = projection(meta.coords);
      if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
      out.push({
        corridor,
        label: meta.label,
        xPct: (pt[0] / MAP_W) * 100,
        yPct: (pt[1] / MAP_H) * 100,
      });
    }
    return out;
  }, [showGlobalDiscovery, sortedCorridors]);

  const quickHubChips = useMemo(() => {
    if (!showGlobalDiscovery) return [];
    const out: JurisdictionSummary[] = [];
    for (const id of QUICK_HUB_CHIP_IDS) {
      const loc = byId.get(id);
      if (loc) out.push(loc);
    }
    return out;
  }, [showGlobalDiscovery, byId]);

  const positioned = useMemo<PositionedStop[]>(() => {
    const items: PositionedStop[] = [];
    for (const item of resolvedStops) {
      const pt = projection([item.loc.lon, item.loc.lat]);
      if (!pt) continue;
      const xPct = (pt[0] / MAP_W) * 100;
      const yPct = (pt[1] / MAP_H) * 100;
      items.push({
        ...item,
        xPct,
        yPct,
        labelYPct: yPct,
        alignRight: xPct > 72,
      });
    }
    // Simple vertical collision avoidance so neighboring labels stay readable on narrow phones
    const sorted = [...items].sort((a, b) => a.labelYPct - b.labelYPct);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (Math.abs(cur.xPct - prev.xPct) < 22 && cur.labelYPct - prev.labelYPct < 12) {
        cur.labelYPct = Math.min(90, prev.labelYPct + 12.5);
      }
    }
    return sorted;
  }, [resolvedStops]);

  const clampZoom = (z: number) => Math.max(1, Math.min(3.5, Math.round(z * 100) / 100));

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (printMode) return;
    if (!allowWheelZoom && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (printMode || zoom <= 1) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.sx;
    const dy = e.clientY - dragRef.current.sy;
    const limit = (zoom - 1) * 260;
    setPan({
      x: Math.max(-limit, Math.min(limit, dragRef.current.px + dx)),
      y: Math.max(-limit, Math.min(limit, dragRef.current.py + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const oceanFill = isDark ? "#090E15" : "#F8FAFC";
  const gratStroke = isDark ? "#162231" : "#E5ECF4";
  const landFill = isDark ? "#182434" : "#E2E8F2";
  const landStroke = isDark ? "#2C3E55" : "#CBD5E1";
  const arcPrimary = isDark ? "#78D5E3" : "#15368A";
  const arcPreview = isDark ? "#FBBF24" : "#B45309";

  return (
    <div className="relative w-full overflow-hidden rounded-[10px] border border-border bg-secondary/40">
      {/* Map Canvas Container */}
      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full overflow-hidden ${
          !printMode && zoom > 1 ? "cursor-grab active:cursor-grabbing touch-none" : ""
        }`}
        style={{ aspectRatio: `${MAP_W} / ${MAP_H}`, minHeight: printMode ? undefined : 220 }}
      >
        <div
          className="relative h-full w-full transition-transform duration-150 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
        >
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="block h-full w-full"
            role="img"
            aria-label="Trade route world map"
          >
            <rect width={MAP_W} height={MAP_H} fill={oceanFill} />
            {gratPath && <path d={gratPath} fill="none" stroke={gratStroke} strokeWidth="0.7" />}
            {landPath && (
              <path d={landPath} fill={landFill} stroke={landStroke} strokeWidth="0.7" />
            )}
            {previewLegs.map((leg, i) => (
              <path
                key={`prev-${leg.from.id}-${leg.to.id}-${i}`}
                d={buildArcPath(leg.from, leg.to)}
                fill="none"
                stroke={arcPreview}
                strokeWidth={2 / Math.sqrt(zoom)}
                strokeDasharray="6 5"
                opacity="0.88"
              />
            ))}
            {legs.map((leg, i) => (
              <path
                key={`leg-${leg.from.id}-${leg.to.id}-${i}`}
                d={buildArcPath(leg.from, leg.to)}
                fill="none"
                stroke={arcPrimary}
                strokeWidth={2.5 / Math.sqrt(zoom)}
                strokeLinecap="round"
                opacity="0.95"
              />
            ))}
          </svg>

          {/* Global Discovery Mode: Clickable Trade Hubs & Live Chokepoints when no route is set yet */}
          {showGlobalDiscovery &&
            globalHubMarkers.map(({ loc, xPct, yPct }) => {
              const scaleInv = zoom > 1 ? 1 / Math.min(zoom, 1.8) : 1;
              return (
                <button
                  key={`hub-${loc.id}`}
                  type="button"
                  title={loc.name}
                  aria-label={`Explore ${loc.name} trade rules`}
                  onClick={() => onSelectLocation?.(loc)}
                  style={{
                    left: `${xPct}%`,
                    top: `${yPct}%`,
                    transform: `translate(-50%, -50%) scale(${scaleInv})`,
                  }}
                  className="pointer-events-auto absolute z-10 flex h-5 w-5 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
                >
                  <span
                    className="block h-2 w-2 rounded-sm border transition-transform hover:scale-125"
                    style={{
                      backgroundColor: isDark ? "#78D5E3" : "#15368A",
                      borderColor: isDark ? "#090E15" : "#FFFFFF",
                      opacity: 0.72,
                    }}
                  />
                </button>
              );
            })}

          {showGlobalDiscovery &&
            corridorMarkers.map(({ corridor, label, xPct, yPct }) => {
              const pct = Math.round(corridor.disruptionProb30d * 100);
              const color = corridorSeverityColor(corridor.disruptionProb30d, isDark);
              const scaleInv = zoom > 1 ? 1 / Math.min(zoom, 1.8) : 1;
              return (
                <button
                  key={`corridor-${corridor.corridorId}`}
                  type="button"
                  title={`${label} — ${pct}% 30d disruption risk`}
                  aria-label={`Analyze ${label} shipping corridor (${pct}% risk)`}
                  onClick={() =>
                    onAskCorridor?.(
                      `Analyze current shipping disruption risk, rerouting options, and affected hardware supply chains for the ${label} corridor (30-day forecast ${pct}%).`
                    )
                  }
                  style={{
                    left: `${xPct}%`,
                    top: `${yPct}%`,
                    transform: `translate(-50%, -50%) scale(${scaleInv})`,
                  }}
                  className="pointer-events-auto absolute z-20 flex h-6 w-6 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
                >
                  <span
                    className="block h-3 w-3 rounded-sm border-2 transition-transform hover:scale-125"
                    style={{
                      backgroundColor: color,
                      borderColor: isDark ? "#090E15" : "#FFFFFF",
                    }}
                  />
                </button>
              );
            })}

          {/* Real HTML Markers & Crisp Readable 12px Labels (never shrink to tiny SVG text on phones) */}
          {positioned.map((item) => {
            const meta = ROLE_META[item.stop.role];
            const dotColor = isDark ? meta.colorDark : meta.colorLight;
            const scaleInv = zoom > 1 ? 1 / Math.min(zoom, 1.8) : 1;
            return (
              <div
                key={`${item.stop.id}-${item.stop.role}`}
                className="pointer-events-none absolute"
                style={{
                  left: `${item.xPct}%`,
                  top: `${item.yPct}%`,
                  transform: `translate(-50%, -50%) scale(${scaleInv})`,
                }}
              >
                <span
                  className="block h-3 w-3 rounded-full border-2 shadow-xs"
                  style={{
                    backgroundColor: dotColor,
                    borderColor: isDark ? "#090E15" : "#FFFFFF",
                  }}
                />
              </div>
            );
          })}

          {positioned.map((item) => {
            const meta = ROLE_META[item.stop.role];
            const dotColor = isDark ? meta.colorDark : meta.colorLight;
            const scaleInv = zoom > 1 ? 1 / Math.min(zoom, 1.8) : 1;
            const tag = (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[12px] font-medium leading-none shadow-xs whitespace-nowrap ${
                  printMode
                    ? "border-[#CBD5E1] bg-[#FFFFFF]/95 text-[#0F172A]"
                    : "border-border bg-card/95 text-foreground"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                <span>{item.loc.name}</span>
              </span>
            );
            return (
              <div
                key={`lbl-${item.stop.id}-${item.stop.role}`}
                className="absolute z-10"
                style={{
                  left: `${item.xPct}%`,
                  top: `${item.labelYPct}%`,
                  transform: item.alignRight
                    ? `translate(calc(-100% - 10px), -50%) scale(${scaleInv})`
                    : `translate(10px, -50%) scale(${scaleInv})`,
                }}
              >
                {onSelectLocation && !printMode ? (
                  <button
                    type="button"
                    onClick={() => onSelectLocation(item.loc)}
                    className="pointer-events-auto cursor-pointer border-0 bg-transparent p-0 text-left hover:opacity-90"
                  >
                    {tag}
                  </button>
                ) : (
                  tag
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Docked Legend & Zoom Controls Strip Underneath (always 12px, clean wrapping on mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {resolvedStops.length > 0 ? (
            resolvedStops.map(({ stop, loc }) => {
              const meta = ROLE_META[stop.role];
              const dotColor = isDark ? meta.colorDark : meta.colorLight;
              return (
                <button
                  key={`chip-${stop.id}-${stop.role}`}
                  type="button"
                  disabled={!onSelectLocation || printMode}
                  onClick={() => onSelectLocation?.(loc)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground enabled:cursor-pointer enabled:hover:bg-secondary"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span>{loc.name}</span>
                  <span className="text-muted-foreground">· {meta.label}</span>
                </button>
              );
            })
          ) : showGlobalDiscovery && sortedCorridors.length > 0 && onAskCorridor ? (
            sortedCorridors.map((corridor) => {
              const label = formatCorridorLabel(corridor.corridorId);
              const pct = Math.round(corridor.disruptionProb30d * 100);
              const color = corridorSeverityColor(corridor.disruptionProb30d, isDark);
              return (
                <button
                  key={`chip-corridor-${corridor.corridorId}`}
                  type="button"
                  onClick={() =>
                    onAskCorridor(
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
                  <span className="font-mono-code text-[11px] text-muted-foreground">{pct}%</span>
                </button>
              );
            })
          ) : showGlobalDiscovery && quickHubChips.length > 0 && onSelectLocation ? (
            quickHubChips.map((loc) => (
              <button
                key={`chip-hub-${loc.id}`}
                type="button"
                onClick={() => onSelectLocation(loc)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
              >
                <span
                  className="h-2 w-2 rounded-sm shrink-0"
                  style={{ backgroundColor: isDark ? "#78D5E3" : "#15368A" }}
                />
                <span>{loc.name}</span>
              </button>
            ))
          ) : (
            <span className="text-muted-foreground">
              No active route stops yet.
            </span>
          )}
        </div>

        {!printMode && (
          <div
            className="flex items-center gap-1 rounded-lg border border-border bg-secondary/50 p-0.5 shrink-0"
            role="group"
            aria-label="Map zoom controls"
          >
            <button
              type="button"
              aria-label="Zoom out map"
              onClick={() =>
                setZoom((prev) => {
                  const next = clampZoom(prev - 0.5);
                  if (next === 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              disabled={zoom <= 1}
              className="flex h-6 w-6 items-center justify-center rounded-md text-foreground hover:bg-card disabled:opacity-35 cursor-pointer"
            >
              <Minus size={12} />
            </button>
            <span className="min-w-[38px] text-center font-mono-code text-[11px] font-medium tabular-nums text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in map"
              onClick={() => setZoom((prev) => clampZoom(prev + 0.5))}
              disabled={zoom >= 3.5}
              className="flex h-6 w-6 items-center justify-center rounded-md text-foreground hover:bg-card disabled:opacity-35 cursor-pointer"
            >
              <Plus size={12} />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                aria-label="Reset map zoom"
                onClick={resetView}
                className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer"
              >
                <RotateCcw size={11} />
              </button>
            )}
            {onOpenExpand && (
              <button
                type="button"
                aria-label="Expand map fullscreen"
                onClick={onOpenExpand}
                className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer"
              >
                <Expand size={11} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Mobile-readable, zoomable vector route map with non-shrinking 12px stop badges,
 * safe scroll behavior, fullscreen expand dialog, and crisp print styling.
 */
export function ZoomableRouteMap(props: ZoomableRouteMapProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <MapViewport
        {...props}
        allowWheelZoom={false}
        onOpenExpand={props.printMode || props.hideExpand ? undefined : () => setExpanded(true)}
      />
      {!props.printMode && !props.hideExpand && (
        <Dialog open={expanded} onOpenChange={setExpanded}>
          <DialogContent className="max-w-5xl bg-card border-border text-foreground p-4 sm:p-5">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-foreground">
                Route Map
              </DialogTitle>
            </DialogHeader>
            <MapViewport {...props} allowWheelZoom />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
