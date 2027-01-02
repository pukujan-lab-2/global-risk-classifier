import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Box,
  ChevronDown,
  FileDown,
  Globe,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import type { CorridorDisruptionForecast } from "../../../server/dataModel.js";
import type { DiscoverBriefingPayload } from "../../../server/discoverBriefing.js";
import type {
  IngestedFileSummary,
  ProjectIngestResult,
} from "../../../server/projectIngest.js";
import type { ComponentHubOverride } from "../spatial/hubCatalog.js";
import type { SupplyChainAnalysis } from "../../../server/supplyChainEngine.js";
import type { A2UIChoiceCard, AgentUiPayload } from "../../../server/tanstackAiStream.js";
import type {
  ChatSession,
  JurisdictionSummary,
  ProductSpec,
  RouteStop,
  VisualBlock,
} from "../../../server/types.js";
import type { ComplianceAnalyticsData } from "../AnalyticsDropdown.js";
import type { LocationAnalyticsItem } from "../FullScreenGlobe.js";
import { RichAnswerText } from "../RichAnswerText.js";
import { VisualBlockView } from "../VisualBlocks.js";
import { A2UIChoiceDeck } from "../spatial/A2UICards.js";
import { BrandWordmark } from "../spatial/BrandMark.js";
import { ChatVisualWidgets } from "../spatial/ChatVisualWidgets.js";
import {
  INLINE_WIDGET_META,
  InlineChatComponentCard,
  type InlineWidgetKind,
} from "./InlineChatComponentCard.js";
import { ResearchDeskHome } from "./ResearchDeskHome.js";

export interface ChatFirstTurnItem {
  id: string;
  userText: string;
  answer?: string;
  streaming?: boolean;
  visual?: VisualBlock;
  choices?: A2UIChoiceCard[];
  agentUi?: AgentUiPayload | null;
  sources?: Array<{ title: string; url: string }>;
  uploadedFiles?: IngestedFileSummary[];
  inlineWidget?: InlineWidgetKind;
  default3d?: boolean;
}

export interface ChatFirstShellProps {
  tone: "clarity" | "telemetry";
  sessions: ChatSession[];
  activeSessionId: string | null;
  turns: ChatFirstTurnItem[];
  busyQuery: boolean;
  uploadingFiles: boolean;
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
  discoverBriefing?: DiscoverBriefingPayload | null;
  discoverLoading?: boolean;
  hubOverrides: Record<string, ComponentHubOverride>;
  hasUploadedDocs: boolean;
  lastIngestResult: ProjectIngestResult | null;
  onSetSurfaceMode: (mode: "friendly" | "technical") => void;
  onSwitchToClassic: () => void;
  onStartNewChat: () => void;
  onOpenSession: (session: ChatSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onAsk: (question: string) => void;
  onEmitWidget: (
    kind: InlineWidgetKind,
    opts?: { customPrompt?: string; default3d?: boolean }
  ) => void;
  onUploadFiles: (files: File[], note?: string) => void;
  onOpenReport: () => void;
  onSelectLocation: (loc: JurisdictionSummary) => void;
  onOverridePartHub: (partId: string, hubId: string) => void;
  onDropHubOnRoute: (hubId: string, role: RouteStop["role"]) => void;
  onPreviewRoute: (stops: RouteStop[]) => void;
  onLoadChoiceInBlueprint: (choice: A2UIChoiceCard) => void;
  onDeepDiveChoice: (choice: A2UIChoiceCard) => void;
}

const MORE_WIDGET_ORDER: InlineWidgetKind[] = [
  "risk",
  "suppliers",
  "tariffs",
  "rulings",
  "logistics",
  "uploads",
  "benchmarks",
];

/**
 * Separate Chat-First shell mounted at `/chat`.
 * Keeps the older Classic multi-screen workspace untouched while sharing live session,
 * data, uploads, and printable briefing state.
 */
export function ChatFirstShell({
  tone,
  sessions,
  activeSessionId,
  turns,
  busyQuery,
  uploadingFiles,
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
  discoverBriefing = null,
  discoverLoading = false,
  hubOverrides,
  hasUploadedDocs,
  lastIngestResult,
  onSetSurfaceMode,
  onSwitchToClassic,
  onStartNewChat,
  onOpenSession,
  onDeleteSession,
  onAsk,
  onEmitWidget,
  onUploadFiles,
  onOpenReport,
  onSelectLocation,
  onOverridePartHub,
  onDropHubOnRoute,
  onPreviewRoute,
  onLoadChoiceInBlueprint,
  onDeepDiveChoice,
}: ChatFirstShellProps) {
  const isClarity = tone === "clarity";
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [active3dTurnId, setActive3dTurnId] = useState<string | null>(null);
  const autoActivatedTurnRef = useRef<string | null>(null);
  const [turnOpenedWidget, setTurnOpenedWidget] = useState<Record<string, InlineWidgetKind | null>>({});
  const [widgetFlashKey, setWidgetFlashKey] = useState(0);
  const widgetAnchorRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const latest = turns.at(-1);
    if (latest?.default3d && autoActivatedTurnRef.current !== latest.id) {
      autoActivatedTurnRef.current = latest.id;
      setActive3dTurnId(latest.id);
    }
  }, [turns]);

  const resolveChecklistWidget = (
    action: "blueprint" | "globe" | "hub" | "walk" | "export",
    ctx?: { title?: string; detail?: string }
  ): InlineWidgetKind => {
    if (action === "globe" || action === "walk") return "globe";
    if (action === "blueprint") return "blueprint";
    if (ctx) {
      const text = `${ctx.title ?? ""} ${ctx.detail ?? ""}`;
      if (/upload|supplier\s+doc|certificate\s+file|bom/i.test(text)) return "uploads";
      if (/hts|tariff|duty|duties|301|classification/i.test(text)) return "tariffs";
      if (/ruling|ul\s*\d|cert|standard|law|cpsc/i.test(text)) return "rulings";
      if (/supplier|sanction|uflpa|forced|factory/i.test(text)) return "suppliers";
      if (/port|ship|freight|logistic|corridor/i.test(text)) return "logistics";
    }
    return "risk";
  };
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || turns.length === 0) return;
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, [turns.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = draft.trim();
    if (!q || busyQuery) return;
    setDraft("");
    onAsk(q);
  };

  const handlePickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    onUploadFiles(files);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col p-3 gap-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={onStartNewChat}
          className="cursor-pointer border-0 bg-transparent p-0"
          aria-label="Global Risk Guide new chat"
        >
          <BrandWordmark tone={tone} />
        </button>
        <button
          type="button"
          aria-label="Collapse sidebar"
          onClick={() => {
            setSidebarOpen(false);
            setMobileMenuOpen(false);
          }}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <span className="hidden md:inline-flex">
            <PanelLeftClose size={16} />
          </span>
          <span className="inline-flex md:hidden">
            <X size={16} />
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          onStartNewChat();
          setMobileMenuOpen(false);
        }}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
      >
        <Plus size={14} />
        <span>New chat</span>
      </button>

      <nav
        aria-label="Saved chats"
        className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5"
      >
        {sessions.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">No saved chats yet.</p>
        ) : (
          sessions.map((s) => {
            const active = s.id === activeSessionId;
            return (
              <div
                key={s.id}
                className={`group flex items-center gap-1 rounded-lg border px-2 py-1.5 ${
                  active
                    ? "border-border bg-card text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenSession(s);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 min-w-0 truncate text-left text-xs font-medium cursor-pointer border-0 bg-transparent p-0 text-inherit"
                >
                  {s.title || "Untitled research"}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${s.title || "chat"}`}
                  onClick={() => onDeleteSession(s.id)}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-muted-foreground hover:text-destructive cursor-pointer border-0 bg-transparent"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })
        )}
      </nav>

      {/* Sidebar Footer: Mode Switch + Separate Classic Workspace Switch */}
      <div className="mt-auto grid gap-2 border-t border-border pt-3">
        <div
          role="group"
          aria-label="Display mode"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-secondary/60 p-0.5"
        >
          <button
            type="button"
            aria-pressed={isClarity}
            onClick={() => onSetSurfaceMode("friendly")}
            className={`rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              isClarity
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Friendly
          </button>
          <button
            type="button"
            aria-pressed={!isClarity}
            onClick={() => onSetSurfaceMode("technical")}
            className={`rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              !isClarity
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Technical
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSwitchToClassic();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
        >
          <LayoutDashboard size={14} />
          <span>Classic Workspace</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`flex h-screen w-full overflow-hidden bg-background text-foreground ${
        isClarity ? "surface-clarity" : ""
      }`}
    >
      {/* Desktop Slim Sidebar */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-[248px] shrink-0 flex-col border-r border-border bg-card/60">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-background/80 border-0 cursor-pointer"
          />
          <aside className="relative z-10 flex h-full w-[264px] max-w-[82vw] flex-col border-r border-border bg-card shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Centered Chat Area */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Mobile Bar / Collapsed Reopen Bar */}
        <header
          className={`flex items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-2.5 ${
            sidebarOpen ? "md:hidden" : ""
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={() => {
                setSidebarOpen(true);
                setMobileMenuOpen(true);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-secondary cursor-pointer"
            >
              <span className="hidden md:inline-flex">
                <PanelLeftOpen size={15} />
              </span>
              <span className="inline-flex md:hidden">
                <Menu size={15} />
              </span>
            </button>
            <BrandWordmark tone={tone} compact />
          </div>
        </header>

        {/* Scrollable Conversation Thread */}
        <div
          ref={scrollRef}
          className={`flex-1 overflow-y-auto px-4 sm:px-6 ${
            turns.length === 0 ? "flex flex-col py-4 sm:py-6" : "py-6"
          }`}
        >
          <div
            className={`mx-auto flex w-full flex-col gap-6 ${
              turns.length === 0 ? "flex-1 max-w-[920px] justify-center" : "max-w-[780px]"
            }`}
          >
            {turns.length === 0 ? (
              <ResearchDeskHome
                tone={tone}
                briefing={discoverBriefing}
                loading={discoverLoading}
                corridorCount={corridorForecasts.length}
                onAsk={onAsk}
                onOpenGlobe={() =>
                  onEmitWidget("globe", {
                    customPrompt: "Explore global trade corridors and live shipping chokepoints.",
                    default3d: true,
                  })
                }
              />
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="chat-turn-optimized flex flex-col gap-3">
                  {/* User Message */}
                  <div className="flex justify-end">
                    <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm border border-border bg-card px-4 py-2.5 text-sm text-foreground shadow-xs">
                      {turn.uploadedFiles && turn.uploadedFiles.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {turn.uploadedFiles.map((f) => (
                            <span
                              key={f.name}
                              className="inline-flex items-center rounded-md border border-border bg-secondary px-2 py-0.5 font-mono-code text-xs text-foreground"
                            >
                              {f.name}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="m-0 leading-relaxed">{turn.userText}</p>
                    </div>
                  </div>

                  {/* Assistant Prose + Inline Components */}
                  <div className="flex flex-col gap-3 min-w-0">
                    {turn.answer && (
                      <div className="text-sm leading-relaxed text-foreground">
                        <RichAnswerText
                          text={turn.answer}
                          tone={tone}
                          streaming={Boolean(turn.streaming)}
                        />
                      </div>
                    )}
                    {turn.streaming && !turn.answer && (
                      <div className="text-xs text-muted-foreground">Researching...</div>
                    )}
                    {turn.visual && <VisualBlockView block={turn.visual} />}
                    {turn.agentUi && (
                      <ChatVisualWidgets
                        agentUi={turn.agentUi}
                        sources={turn.sources}
                        answerText={turn.answer}
                        tone={tone}
                        hasSources={Boolean(turn.sources?.length)}
                        hasActiveProduct={selectedProducts.length > 0}
                        streaming={turn.streaming}
                        activeAction={(() => {
                          const cur = turnOpenedWidget[turn.id] ?? turn.inlineWidget;
                          if (!cur) return null;
                          if (cur === "blueprint") return "blueprint";
                          if (cur === "globe") return "globe";
                          return "hub";
                        })()}
                        onNavigateAction={(action, ctx) => {
                          if (action === "export") {
                            onOpenReport();
                            return;
                          }
                          const mapped = resolveChecklistWidget(action, ctx);
                          const nextVal = ctx
                            ? mapped
                            : turnOpenedWidget[turn.id] === mapped
                              ? null
                              : mapped;
                          setTurnOpenedWidget((prev) => ({
                            ...prev,
                            [turn.id]: nextVal,
                          }));
                          if (nextVal) {
                            setWidgetFlashKey((k) => k + 1);
                            requestAnimationFrame(() => {
                              requestAnimationFrame(() => {
                                widgetAnchorRefs.current[turn.id]?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "nearest",
                                });
                              });
                            });
                          }
                        }}
                      />
                    )}
                    {turn.choices && turn.choices.length > 0 && (
                      <A2UIChoiceDeck
                        choices={turn.choices}
                        tone={tone}
                        onLoadInBlueprint={onLoadChoiceInBlueprint}
                        onDeepDive={onDeepDiveChoice}
                      />
                    )}
                    {(turnOpenedWidget[turn.id] ?? turn.inlineWidget) && (
                      <div
                        ref={(el) => {
                          widgetAnchorRefs.current[turn.id] = el;
                        }}
                        key={
                          turnOpenedWidget[turn.id]
                            ? `w-${turn.id}-${turnOpenedWidget[turn.id]}-${widgetFlashKey}`
                            : `w-${turn.id}`
                        }
                        className={
                          widgetFlashKey > 0 && turnOpenedWidget[turn.id]
                            ? "rounded-xl chat-return-flash"
                            : ""
                        }
                      >
                      <InlineChatComponentCard
                        turnId={turn.id}
                        kind={(turnOpenedWidget[turn.id] ?? turn.inlineWidget)!}
                        tone={tone}
                        is3dActive={active3dTurnId === turn.id}
                        onActivate3d={() => setActive3dTurnId(turn.id)}
                        onDeactivate3d={() =>
                          setActive3dTurnId((prev) => (prev === turn.id ? null : prev))
                        }
                        onClose={
                          turnOpenedWidget[turn.id]
                            ? () =>
                                setTurnOpenedWidget((prev) => ({
                                  ...prev,
                                  [turn.id]: null,
                                }))
                            : undefined
                        }
                        atlas={atlas}
                        byId={byId}
                        metricsById={metricsById}
                        routeStops={routeStops}
                        previewStops={previewStops}
                        selectedProducts={selectedProducts}
                        supplyChain={supplyChain}
                        supplyLoading={supplyLoading}
                        analytics={analytics}
                        corridorForecasts={corridorForecasts}
                        hubOverrides={hubOverrides}
                        hasUploadedDocs={hasUploadedDocs}
                        uploadingFiles={uploadingFiles}
                        lastIngestResult={lastIngestResult}
                        onSelectLocation={onSelectLocation}
                        onOverridePartHub={onOverridePartHub}
                        onDropHubOnRoute={onDropHubOnRoute}
                        onPreviewRoute={onPreviewRoute}
                        onUploadFiles={onUploadFiles}
                        onOpenUploads={() => onEmitWidget("uploads")}
                        onAskRule={onAsk}
                        onOpenReport={onOpenReport}
                      />
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sticky Quiet Bottom Composer */}
        <div className="border-t border-border bg-background/95 px-4 py-3 sm:px-6">
          <div className="mx-auto flex w-full max-w-[920px] flex-col gap-2">
            {/* Compact On-Demand Component Triggers */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pb-0.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() =>
                  routeStops.length === 0
                    ? onEmitWidget("globe", {
                        customPrompt: "Explore global trade corridors and live shipping chokepoints.",
                        default3d: true,
                      })
                    : onEmitWidget("globe")
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 sm:px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
              >
                <Globe size={13} className="text-muted-foreground" />
                <span className="sm:hidden">Globe</span>
                <span className="hidden sm:inline">Route globe</span>
              </button>
              <button
                type="button"
                onClick={() => onEmitWidget("blueprint")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 sm:px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
              >
                <Box size={13} className="text-muted-foreground" />
                <span className="sm:hidden">Blueprint</span>
                <span className="hidden sm:inline">3D blueprint</span>
              </button>
              <button
                type="button"
                onClick={() => onEmitWidget("graph")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 sm:px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
              >
                <Share2 size={13} className="text-muted-foreground" />
                <span className="sm:hidden">Graph</span>
                <span className="hidden sm:inline">3D supply graph</span>
              </button>

              <div ref={moreRef} className="relative shrink-0">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 sm:px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                >
                  <span className="sm:hidden">More</span>
                  <span className="hidden sm:inline">More views</span>
                  <ChevronDown size={12} />
                </button>
                {moreOpen && (
                  <div
                    role="menu"
                    className="fixed bottom-28 left-4 z-40 w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl sm:absolute sm:bottom-9 sm:left-0"
                  >
                    {MORE_WIDGET_ORDER.map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreOpen(false);
                          onEmitWidget(kind);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent"
                      >
                        <span>{INLINE_WIDGET_META[kind].label}</span>
                        <span className="text-muted-foreground font-normal">
                          {INLINE_WIDGET_META[kind].shortDesc}
                        </span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenReport();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--accent)] hover:bg-secondary cursor-pointer border-0 bg-transparent"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileDown size={13} />
                        <span>Printable PDF report</span>
                      </span>
                      <span className="text-muted-foreground font-normal">With map</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Prompt Input */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 rounded-xl border border-border bg-card p-1.5 pl-2 focus-within:border-[var(--line-strong)]"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handlePickFiles}
              />
              <button
                type="button"
                aria-label="Upload parts list or certificate"
                disabled={uploadingFiles}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer disabled:opacity-40"
              >
                <Paperclip size={16} />
              </button>
              <div className="relative min-w-0 flex-1">
                <input
                  id="chat-first-prompt"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder=" "
                  aria-label="Ask anything"
                  className="peer w-full bg-transparent px-1 py-2 text-sm text-foreground focus:outline-none"
                />
                {!draft && (
                  <label
                    htmlFor="chat-first-prompt"
                    className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
                  >
                    Ask anything
                  </label>
                )}
              </div>
              <button
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || busyQuery}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp size={16} />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
