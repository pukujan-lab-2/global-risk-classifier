export type InlineWidgetKind =
  | "risk"
  | "globe"
  | "blueprint"
  | "graph"
  | "suppliers"
  | "tariffs"
  | "rulings"
  | "logistics"
  | "uploads"
  | "benchmarks";

export const INLINE_WIDGET_META: Record<
  InlineWidgetKind,
  { label: string; shortDesc: string; defaultPrompt: string }
> = {
  risk: {
    label: "Risk overview",
    shortDesc: "5 pillars",
    defaultPrompt: "Show the 5-pillar risk overview.",
  },
  globe: {
    label: "Route globe",
    shortDesc: "2D & 3D map",
    defaultPrompt: "Show my route on the map and globe.",
  },
  blueprint: {
    label: "3D blueprint",
    shortDesc: "Parts & CAD",
    defaultPrompt: "Show the parts breakdown and 3D blueprint.",
  },
  graph: {
    label: "3D supply graph",
    shortDesc: "5-stage chain",
    defaultPrompt: "Show the supply network graph.",
  },
  suppliers: {
    label: "Suppliers & factories",
    shortDesc: "Sanctions",
    defaultPrompt: "Screen suppliers and factories for this route.",
  },
  tariffs: {
    label: "Trade & duties",
    shortDesc: "Tariff costs",
    defaultPrompt: "Show estimated trade duties for this route.",
  },
  rulings: {
    label: "Customs rulings",
    shortDesc: "Safety laws",
    defaultPrompt: "Show customs rulings and safety laws.",
  },
  logistics: {
    label: "Logistics & ports",
    shortDesc: "Corridors",
    defaultPrompt: "Show shipping corridor risks and ports.",
  },
  uploads: {
    label: "Uploads & parts",
    shortDesc: "BOM & PDFs",
    defaultPrompt: "Open file uploads for parts lists and certificates.",
  },
  benchmarks: {
    label: "Data & benchmarks",
    shortDesc: "Freshness",
    defaultPrompt: "Show data freshness and benchmarks.",
  },
};

export function detectInlineWidgetKind(question: string): InlineWidgetKind | null {
  const q = question.trim().toLowerCase();
  if (!q) return null;
  const wordCount = q.split(/\s+/).length;
  const hasExplicitShow =
    /\b(show|open|display|view|render|draw|plot|print|see|pull\s+up|bring\s+up|pop\s+open)\b/i.test(
      q
    ) || wordCount <= 4;
  if (!hasExplicitShow) return null;

  if (/\b(blueprints?|3d\s*models?|exploded|hardware\s*anatomy|parts?\s*3d)\b/i.test(q)) {
    return "blueprint";
  }
  if (/\b(3d\s*graphs?|supply\s*graphs?|network\s*graphs?|supply\s*chain\s*graphs?|multi[-\s]?tier)\b/i.test(q)) {
    return "graph";
  }
  if (/\b(globes?|world\s*map|route\s*map|show\s+the\s+map|on\s+the\s+map)\b/i.test(q)) {
    return "globe";
  }
  if (/\b(suppliers?|sanctions?|factory|factories|ownership|forced\s+labor)\b/i.test(q)) {
    return "suppliers";
  }
  if (/\b(tariffs?|duty|duties|customs\s+costs?|hs\s*codes?|landed\s+costs?)\b/i.test(q)) {
    return "tariffs";
  }
  if (/\b(rulings?|safety\s+laws?|regulations?|statutes?|recalls?)\b/i.test(q)) {
    return "rulings";
  }
  if (/\b(logistics?|ports?|corridors?|shipping\s+risks?|straits?|chokepoints?)\b/i.test(q)) {
    return "logistics";
  }
  if (/\b(uploads?|attach\s+bom|certificates?|invoices?)\b/i.test(q)) {
    return "uploads";
  }
  if (/\b(benchmarks?|freshness|data\s+sources?|brier)\b/i.test(q)) {
    return "benchmarks";
  }
  if (/\b(risk\s+overview|scorecards?|five[-\s]?pillars?|5[-\s]?pillars?)\b/i.test(q)) {
    return "risk";
  }
  return null;
}
