import { useState } from "react";
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { ArrowUpRight, ChevronDown, ExternalLink } from "lucide-react";
import type { DiscoverBriefingPayload } from "../../../server/discoverBriefing.js";

export interface ResearchDeskHomeProps {
  tone: "clarity" | "telemetry";
  briefing: DiscoverBriefingPayload | null;
  loading?: boolean;
  corridorCount: number;
  onAsk: (question: string) => void;
  onOpenGlobe: () => void;
}

interface HardwareSpecimen {
  id: string;
  title: string;
  route: string;
  imageSrc: string;
  imageAlt: string;
  dimOnDark?: boolean;
  prompt: string;
}

const HARDWARE_SPECIMENS: HardwareSpecimen[] = [
  {
    id: "battery-pack",
    title: "48V Battery Pack",
    route: "CN · VN → CA",
    imageSrc: "/discover/battery-pack.jpg",
    imageAlt: "48V cylindrical lithium-ion battery pack module",
    prompt:
      "Compare sourcing a 48V lithium-ion battery pack from China vs Vietnam and selling in California, including Section 301 duties, UL 2271 certification, and origin rules.",
  },
  {
    id: "humanoid-actuator",
    title: "Humanoid Actuator",
    route: "JP · CN → US",
    imageSrc: "/discover/humanoid-actuator.jpg",
    imageAlt: "Machined humanoid robotic actuator arm",
    prompt:
      "Analyze sourcing humanoid robot actuator kits from Japan vs China into the US, including duties, export controls, and critical components.",
  },
  {
    id: "agri-drone",
    title: "Agricultural Drone",
    route: "VN → US · EU",
    imageSrc: "/discover/agri-drone.jpg",
    imageAlt: "Autonomous carbon agricultural hexacopter drone",
    dimOnDark: true,
    prompt:
      "Compare shipping autonomous agricultural drones from Vietnam into the US and EU, including aviation compliance, tariffs, and supply chain risks.",
  },
  {
    id: "ai-wafer",
    title: "AI Compute Wafer",
    route: "TW → US",
    imageSrc: "/discover/ai-wafer.jpg",
    imageAlt: "Silicon semiconductor wafer and multi-die AI compute chip",
    prompt:
      "Evaluate supply chain, BIS export control, and customs risks for AI compute wafers and multi-die chip packages moving from Taiwan to the US.",
  },
];

const GLOBE_W = 380;
const GLOBE_H = 340;
const GLOBE_CX = 190;
const GLOBE_CY = 172;
const GLOBE_R = 148;

const PREVIEW_PROJECTION = geoOrthographic()
  .rotate([78, -18])
  .scale(GLOBE_R)
  .translate([GLOBE_CX, GLOBE_CY])
  .clipAngle(90);

const previewPath = geoPath(PREVIEW_PROJECTION);

interface CachedGlobePaths {
  land: string;
  graticule: string;
  arcs: string[];
  hotspot: [number, number] | null;
  endpoints: Array<[number, number]>;
}

let cachedGlobePaths: CachedGlobePaths | null = null;

function buildPreviewArc(from: [number, number], to: [number, number]): string {
  const interp = geoInterpolate(from, to);
  const featureLine = {
    type: "LineString" as const,
    coordinates: Array.from({ length: 40 }, (_, i) => interp(i / 39)),
  };
  return previewPath(featureLine as GeoPermissibleObjects) ?? "";
}

function getGlobePaths(): CachedGlobePaths {
  if (cachedGlobePaths) return cachedGlobePaths;

  let land = "";
  let graticule = "";
  try {
    const topo = worldAtlas as unknown as {
      objects: { countries?: unknown; land?: unknown };
    };
    const obj = topo.objects.land ?? topo.objects.countries;
    const fc = feature(topo as never, obj as never) as unknown as GeoPermissibleObjects;
    land = previewPath(fc) ?? "";
    graticule = previewPath(geoGraticule10()) ?? "";
  } catch {
    land = "";
    graticule = "";
  }

  const pacificOrigin: [number, number] = [114.17, 22.32];
  const usWest: [number, number] = [-122.4, 37.8];
  const usGulf: [number, number] = [-81.5, 25.8];
  const europeHub: [number, number] = [-4.5, 48.4];
  const hotspotCoords: [number, number] = [-81.8, 23.8];

  const GLOBE_CENTER: [number, number] = [-78, 18];
  const isVisible = (coord: [number, number]) =>
    geoDistance(coord, GLOBE_CENTER) < Math.PI / 2 - 0.02;

  const hotspotPt = isVisible(hotspotCoords) ? PREVIEW_PROJECTION(hotspotCoords) : null;
  const endpoints: Array<[number, number]> = [];
  for (const coord of [pacificOrigin, usWest, usGulf, europeHub]) {
    if (!isVisible(coord)) continue;
    const pt = PREVIEW_PROJECTION(coord);
    if (pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
      endpoints.push([pt[0], pt[1]]);
    }
  }

  cachedGlobePaths = {
    land,
    graticule,
    arcs: [buildPreviewArc(pacificOrigin, usWest), buildPreviewArc(usGulf, europeHub)].filter(
      Boolean
    ),
    hotspot:
      hotspotPt && Number.isFinite(hotspotPt[0]) && Number.isFinite(hotspotPt[1])
        ? [hotspotPt[0], hotspotPt[1]]
        : null,
    endpoints,
  };
  return cachedGlobePaths;
}

export function ResearchDeskHome({
  tone,
  briefing,
  loading = false,
  corridorCount,
  onAsk,
  onOpenGlobe,
}: ResearchDeskHomeProps) {
  const [newsOpen, setNewsOpen] = useState(false);
  const isClarity = tone === "clarity";
  const globe = getGlobePaths();

  const items = briefing?.items ?? [];
  const hasUrgent = items.some((i) => i.urgent);
  const newsCount = briefing?.newsCount ?? items.length;
  const barHeadline =
    briefing?.urgentHeadline ??
    (loading ? "Checking global trade alerts..." : "Global shipping and trade briefing");
  const activeCorridorLabel =
    corridorCount > 0 ? `${corridorCount} live corridors` : "6 live corridors";

  const globeColors = isClarity
    ? {
        ocean: "#EEF3FA",
        oceanStroke: "#C8D6E6",
        graticule: "#D7E2F0",
        land: "#D4DFEC",
        coast: "#8BA3BE",
        arc: "#15368A",
        hotspot: "#E64528",
        hotspotHalo: "rgba(230, 69, 40, 0.22)",
        canvasBg: "#F7FAFD",
      }
    : {
        ocean: "#0A0F16",
        oceanStroke: "#1C2938",
        graticule: "#162130",
        land: "#131C28",
        coast: "#2B3D52",
        arc: "#78D5E3",
        hotspot: "#E53935",
        hotspotHalo: "rgba(229, 57, 53, 0.28)",
        canvasBg: "#0A0F16",
      };

  return (
    <div className="my-auto flex w-full max-w-[920px] flex-col gap-3.5 py-2">
      {/* 1. Collapsed Urgent / Live News Bar */}
      <section
        aria-label="Urgent trade alerts"
        className="w-full overflow-hidden rounded-lg border border-border bg-card"
      >
        <button
          type="button"
          aria-expanded={newsOpen}
          onClick={() => setNewsOpen((v) => !v)}
          className="flex min-h-[42px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-secondary/50 cursor-pointer border-0 bg-transparent transition-colors"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: hasUrgent ? "#E53935" : "var(--accent)" }}
            />
            <span className="shrink-0 font-mono-code text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
              {hasUrgent ? "URGENT" : "LIVE"}
            </span>
            <span className="h-3.5 w-px shrink-0 bg-border" aria-hidden="true" />
            <span className="truncate text-xs sm:text-[13px] font-normal text-muted-foreground">
              {barHeadline}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span>{newsCount > 0 ? `News (${newsCount})` : "News"}</span>
            <ChevronDown
              size={14}
              className={`transition-transform duration-150 ${newsOpen ? "rotate-180" : ""}`}
            />
          </span>
        </button>

        {newsOpen && (
          <div className="max-h-64 overflow-y-auto border-t border-border divide-y divide-border">
            {items.length === 0 ? (
              <button
                type="button"
                onClick={() =>
                  onAsk(
                    "Summarize the latest global shipping disruptions, tariff hikes, and trade alerts affecting hardware supply chains."
                  )
                }
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-medium text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent"
              >
                <span>Check latest global shipping and tariff disruptions</span>
                <ArrowUpRight size={14} className="shrink-0 text-muted-foreground" />
              </button>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-secondary/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onAsk(item.prompt)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer border-0 bg-transparent p-0"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: item.urgent ? "#E53935" : "var(--accent)",
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {item.headline}
                    </span>
                    <span className="hidden sm:inline shrink-0 font-mono-code text-[11px] text-muted-foreground">
                      {item.source}
                    </span>
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Read source: ${item.headline}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <ExternalLink size={12} />
                  </a>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* 2. Asymmetric 2-Column Research Showcase */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
        {/* Left: Architectural Globe Corridor Preview Card */}
        <button
          type="button"
          onClick={onOpenGlobe}
          className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left cursor-pointer p-0 transition-colors hover:border-[var(--line-strong)] md:col-span-6"
        >
          <div
            className="flex flex-1 min-h-[260px] w-full items-center justify-center p-2 sm:p-4"
            style={{ backgroundColor: globeColors.canvasBg }}
          >
            <svg
              viewBox={`0 0 ${GLOBE_W} ${GLOBE_H}`}
              className="h-full max-h-[310px] w-full"
              role="img"
              aria-label="Global trade corridor preview globe"
            >
              <circle
                cx={GLOBE_CX}
                cy={GLOBE_CY}
                r={GLOBE_R}
                fill={globeColors.ocean}
                stroke={globeColors.oceanStroke}
                strokeWidth="1"
              />
              {globe.graticule && (
                <path
                  d={globe.graticule}
                  fill="none"
                  stroke={globeColors.graticule}
                  strokeWidth="0.65"
                />
              )}
              {globe.land && (
                <path
                  d={globe.land}
                  fill={globeColors.land}
                  stroke={globeColors.coast}
                  strokeWidth="0.85"
                />
              )}
              {globe.arcs.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke={globeColors.arc}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.92"
                />
              ))}
              {globe.endpoints.map(([cx, cy], idx) => (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r="3"
                  fill={globeColors.arc}
                />
              ))}
              {globe.hotspot && (
                <g>
                  <circle
                    cx={globe.hotspot[0]}
                    cy={globe.hotspot[1]}
                    r="8"
                    fill={globeColors.hotspotHalo}
                  />
                  <circle
                    cx={globe.hotspot[0]}
                    cy={globe.hotspot[1]}
                    r="3.2"
                    fill={globeColors.hotspot}
                  />
                </g>
              )}
            </svg>
          </div>
          <div className="flex w-full items-center justify-between gap-3 border-t border-border bg-card px-4 py-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                Global Trade Corridors
              </div>
              <div className="font-mono-code text-[11px] text-muted-foreground">
                {activeCorridorLabel}
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
              <span>Open globe</span>
              <ArrowUpRight size={14} />
            </span>
          </div>
        </button>

        {/* Right: 2x2 Hardware Specimen Cards */}
        <div className="grid grid-cols-2 gap-3 md:col-span-6">
          {HARDWARE_SPECIMENS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onAsk(item.prompt)}
              className="group relative flex min-h-[156px] sm:min-h-[178px] w-full flex-col justify-end overflow-hidden rounded-xl border border-border bg-card text-left cursor-pointer p-0 transition-colors hover:border-[var(--line-strong)]"
            >
              <img
                src={item.imageSrc}
                alt={item.imageAlt}
                loading="eager"
                className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                  item.dimOnDark && !isClarity ? "brightness-[0.82] contrast-[1.04]" : ""
                }`}
              />
              <div className="relative z-10 w-full border-t border-white/10 bg-[#090d13]/85 px-3 py-2.5">
                <div className="truncate text-xs sm:text-[13px] font-semibold text-[#F0F6FC]">
                  {item.title}
                </div>
                <div className="font-mono-code text-[11px] text-[#9FB0C4]">
                  {item.route}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
