import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, GitBranch } from "lucide-react";

const PROSE_HIGHLIGHT_RE =
  /(\b(?:stop-sale(?:\s+orders?)?|detain(?:ed|ing)?|detention|recall(?:s|ed|ing)?|forced[- ]labor|fire\/burn\s+hazards?|delistings?|seizure|banned|blocker|high\s+risk)\b|(?:~?\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?%\+?|\$\d[\d,]*(?:\.\d+)?(?:\s*[–-]\s*\$?\d[\d,]*(?:\.\d+)?)?|\b\d+\s*[–-]\s*\d+\s*(?:days?|weeks?|months?)\b)|\b(?:UL\s*\d{3,4}[A-Z]?|UN\s*38\.3|IEC\s*\d{4,5}(?:-\d+)?|Section\s+\d{3}|Public\s+Law\s+[\d-]+|HS\s*\d{4,6}(?:\.\d{2})?|GBL\s*§\s*[\d\w-]+|§\s*[\d\w-]+|UFLPA|CPSC|CBP|OFAC|BIS|OSHA|EPA|FDA|FCC|RoHS|REACH|CE\s+mark(?:ing)?|CCC|MFN)\b)/gi;

const RISK_TERM_RE =
  /^(?:stop-sale(?:\s+orders?)?|detain(?:ed|ing)?|detention|recall(?:s|ed|ing)?|forced[- ]labor|fire\/burn\s+hazards?|delistings?|seizure|banned|blocker|high\s+risk)$/i;
const RATE_TERM_RE =
  /^(?:~?\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?%\+?|\$\d[\d,]*(?:\.\d+)?(?:\s*[–-]\s*\$?\d[\d,]*(?:\.\d+)?)?|\d+\s*[–-]\s*\d+\s*(?:days?|weeks?|months?))$/i;

function highlightProseTokens(
  segment: string,
  isClarity: boolean,
  keyPrefix: string
): React.ReactNode[] {
  const pieces = segment.split(PROSE_HIGHLIGHT_RE);
  return pieces.map((piece, i) => {
    if (!piece) return null;
    if (i % 2 === 1) {
      if (RISK_TERM_RE.test(piece)) {
        return (
          <span
            key={`${keyPrefix}-${i}`}
            className={
              isClarity
                ? "font-semibold text-[#C81E1E]"
                : "font-semibold text-[#FB7185]"
            }
          >
            {piece}
          </span>
        );
      }
      if (RATE_TERM_RE.test(piece)) {
        return (
          <span
            key={`${keyPrefix}-${i}`}
            className={
              isClarity
                ? "font-mono-code font-semibold text-[#B45309]"
                : "font-mono-code font-semibold text-[#FBBF24]"
            }
          >
            {piece}
          </span>
        );
      }
      return (
        <span
          key={`${keyPrefix}-${i}`}
          className={
            isClarity
              ? "font-semibold text-[#15368A]"
              : "font-semibold text-[#78D5E3]"
          }
        >
          {piece}
        </span>
      );
    }
    return <span key={`${keyPrefix}-${i}`}>{piece}</span>;
  });
}

function leadInAccentClass(line: string, isClarity: boolean): string | null {
  const m = line.match(/^\*\*((?:\d+\.\s+)?[^*]{2,90}[:.])\*\*/);
  if (!m) return null;
  const heading = m[1].toLowerCase();
  if (/(risk|recall|forced[- ]labor|safety\s+climate|blocker|detention|enforcement)/.test(heading)) {
    return isClarity ? "border-[#DC2626]/60" : "border-[#FB7185]/70";
  }
  if (/(tariff|duties|duty|cost|estimate|import\s+dut)/.test(heading)) {
    return isClarity ? "border-[#D97706]/60" : "border-[#FBBF24]/70";
  }
  return isClarity ? "border-[#15368A]/55" : "border-[#78D5E3]/65";
}

function renderInline(text: string, isClarity: boolean): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (!part) return null;
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noreferrer"
          className={
            isClarity
              ? "inline-flex items-center gap-0.5 font-medium text-[#15368A] underline underline-offset-2 hover:text-[#0F172A]"
              : "inline-flex items-center gap-0.5 font-medium text-[#78D5E3] underline underline-offset-2 hover:text-[#F1F5F9]"
          }
        >
          <span>{linkMatch[1]}</span>
          <ExternalLink size={10} className="shrink-0" />
        </a>
      );
    }
    if (part.startsWith("***") && part.endsWith("***") && part.length > 6) {
      return (
        <strong
          key={idx}
          className={isClarity ? "font-semibold italic text-[#0F172A]" : "font-semibold italic text-[#F8FAFC]"}
        >
          {highlightProseTokens(part.slice(3, -3), isClarity, `bi-${idx}`)}
        </strong>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={idx}
          className={isClarity ? "font-semibold text-[#0F172A]" : "font-semibold text-[#F8FAFC]"}
        >
          {highlightProseTokens(part.slice(2, -2), isClarity, `b-${idx}`)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className={
            isClarity
              ? "font-mono-code px-1.5 py-0.5 rounded-[5px] bg-[#EEF2F7] text-[#15368A] text-[0.86em] border border-[#DCE3EE]"
              : "font-mono-code px-1.5 py-0.5 rounded-[5px] bg-[#0D1924] text-[#78D5E3] text-[0.86em] border border-[#78D5E3]/25"
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      part.startsWith("*") &&
      part.endsWith("*") &&
      part.length > 2 &&
      !part.startsWith("**")
    ) {
      return (
        <em key={idx} className={isClarity ? "italic text-[#0F172A]" : "italic text-[#F8FAFC]"}>
          {highlightProseTokens(part.slice(1, -1), isClarity, `i-${idx}`)}
        </em>
      );
    }
    return <span key={idx}>{highlightProseTokens(part, isClarity, `t-${idx}`)}</span>;
  });
}

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.startsWith("|") && t.endsWith("|") && t.split("|").length >= 3;
}

function isTableDivider(line: string): boolean {
  const t = line.trim();
  if (!isTableRow(t)) return false;
  const cells = t
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim());
}

function sanitizeDirectives(raw: string): string {
  return raw
    .replace(/\[\[(?:WORKSPACE_ACTION|UI_CONTEXT|A2UI_CHOICES|AGENT_UI):[\s\S]*?\]\]/g, "")
    .replace(/\[\[(?:WORKSPACE_ACTION|UI_CONTEXT|A2UI_CHOICES|AGENT_UI):[\s\S]*$/g, "")
    .trim();
}

function parseMermaidSteps(code: string): Array<{ from: string; to: string; edgeLabel?: string }> {
  const labelMap = new Map<string, string>();
  const cleanNodeLabel = (raw: string): string => {
    const trimmed = raw.trim();
    const idMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\s*(?:\[\s*"?([^"\]]+)"?\s*\]|\(\s*"?([^")]+)"?\s*\)|\{\s*"?([^"}]+)"?\s*\})?/);
    if (!idMatch) return trimmed.replace(/["`]/g, "");
    const id = idMatch[1];
    const explicit = (idMatch[2] ?? idMatch[3] ?? idMatch[4] ?? "").trim();
    if (explicit) {
      labelMap.set(id, explicit);
      return explicit;
    }
    return labelMap.get(id) ?? id.replace(/[_-]+/g, " ");
  };

  const edges: Array<{ from: string; to: string; edgeLabel?: string }> = [];
  for (const rawLine of code.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/;$/, "");
    if (
      !line ||
      /^(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|subgraph|end|style|classDef|linkStyle|click|%%)/i.test(
        line
      )
    ) {
      continue;
    }
    // Stand-alone node definitions like A[Battery Factory]
    const defMatch = line.match(/^([A-Za-z0-9_.-]+)\s*[\[\(\{]"?([^"\]\)\}]+)"?[\]\)\}]$/);
    if (defMatch) {
      labelMap.set(defMatch[1], defMatch[2].trim());
      continue;
    }
    // Arrow transitions: A -->|label| B or A -- label --> B or A -> B
    const arrowPipe = line.match(/^(.+?)\s*-{1,2}>\s*\|([^|]+)\|\s*(.+)$/);
    if (arrowPipe) {
      edges.push({
        from: cleanNodeLabel(arrowPipe[1]),
        edgeLabel: arrowPipe[2].trim(),
        to: cleanNodeLabel(arrowPipe[3]),
      });
      continue;
    }
    const arrowSimple = line.match(/^(.+?)\s*(?:-->|==>|-.->|->)\s*(.+)$/);
    if (arrowSimple) {
      edges.push({
        from: cleanNodeLabel(arrowSimple[1]),
        to: cleanNodeLabel(arrowSimple[2]),
      });
    }
  }
  return edges.slice(0, 8);
}

export function RichAnswerText({
  text,
  sources,
  tone = "telemetry",
  compact = false,
  streaming = false,
}: {
  text: string;
  modelUsed?: string;
  sources?: Array<{ title: string; url: string }>;
  tone?: "clarity" | "telemetry";
  compact?: boolean;
  streaming?: boolean;
}) {
  const isClarity = tone === "clarity";
  const cleanedFull = sanitizeDirectives(text);
  const startedStreamingRef = useRef(streaming);
  if (streaming) startedStreamingRef.current = true;

  const [visibleLen, setVisibleLen] = useState<number>(() =>
    streaming ? Math.min(cleanedFull.length, 16) : cleanedFull.length
  );

  // Smooth gliding reveal both during SSE arrival and as the tail finishes — never snap-dumping on completion
  useEffect(() => {
    if (!streaming && !startedStreamingRef.current) {
      setVisibleLen(cleanedFull.length);
      return;
    }
    if (cleanedFull.length < visibleLen) {
      setVisibleLen(cleanedFull.length);
      return;
    }
    if (visibleLen >= cleanedFull.length) return;

    let raf = 0;
    let lastTick = performance.now();
    const step = (now: number) => {
      if (now - lastTick >= 22) {
        lastTick = now;
        setVisibleLen((prev) => {
          const remaining = cleanedFull.length - prev;
          if (remaining <= 0) return prev;
          const stride =
            remaining > 1200
              ? 8
              : remaining > 600
              ? 6
              : remaining > 220
              ? 4
              : remaining > 60
              ? 3
              : 2;
          return Math.min(cleanedFull.length, prev + stride);
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cleanedFull, streaming, visibleLen]);

  const cleaned =
    streaming || (startedStreamingRef.current && visibleLen < cleanedFull.length)
      ? cleanedFull.slice(0, visibleLen)
      : cleanedFull;
  const lines = cleaned.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ text: string; nested: boolean }> = [];
  let listOrdered = false;

  const bodyCls = compact
    ? `text-[12.5px] leading-[1.6] ${isClarity ? "text-[#334155]" : "text-[#CBD5E1]"}`
    : `text-[14px] leading-[1.68] ${isClarity ? "text-[#334155]" : "text-[#CBD5E1]"}`;

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      blocks.push(
        <ol
          key={`ol-${keyBase}`}
          className={`my-1 pl-5 grid gap-1.5 list-decimal ${
            isClarity
              ? "marker:text-[#15368A]/80 text-[#334155]"
              : "marker:text-[#78D5E3]/80 text-[#CBD5E1]"
          }`}
        >
          {listItems.map((item, i) => (
            <li
              key={i}
              className={`${bodyCls} ${item.nested ? "ml-4 list-[circle]" : ""}`}
            >
              {renderInline(item.text, isClarity)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={`ul-${keyBase}`}
          className={`my-1 pl-4 grid gap-1.5 list-disc ${
            isClarity
              ? "marker:text-[#15368A]/80 text-[#334155]"
              : "marker:text-[#38BDF8]/80 text-[#CBD5E1]"
          }`}
        >
          {listItems.map((item, i) => (
            <li
              key={i}
              className={`${bodyCls} ${item.nested ? "ml-4 list-[circle]" : ""}`}
            >
              {renderInline(item.text, isClarity)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
    listOrdered = false;
  };

  let idx = 0;
  while (idx < lines.length) {
    const rawLine = lines[idx];
    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();

    if (!line) {
      flushList(idx);
      idx += 1;
      continue;
    }

    // Fenced blocks (convert stray mermaid graphs into visual flow strips rather than raw code dumps)
    if (line.startsWith("```")) {
      flushList(idx);
      const lang = line.slice(3).trim().toLowerCase();
      const fenceLines: string[] = [];
      let endIdx = idx + 1;
      while (endIdx < lines.length && !lines[endIdx].trim().startsWith("```")) {
        fenceLines.push(lines[endIdx]);
        endIdx += 1;
      }
      const codeBody = fenceLines.join("\n").trim();
      if (lang === "mermaid") {
        const steps = parseMermaidSteps(codeBody);
        if (steps.length > 0) {
          blocks.push(
            <div
              key={`flow-${idx}`}
              className={`my-2 rounded-[10px] border p-3 grid gap-2 ${
                isClarity
                  ? "border-[#DCE3EE] bg-[#FFFFFF]"
                  : "border-[#94C5E8]/22 bg-[#08131E]/85"
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                  isClarity ? "text-[#15368A]" : "text-[#78D5E3]"
                }`}
              >
                <GitBranch size={12} />
                <span>Visual Flow</span>
              </div>
              <div className="grid gap-1.5">
                {steps.map((st, sIdx) => (
                  <div key={sIdx} className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span
                      className={`rounded-[6px] border px-2 py-1 font-medium ${
                        isClarity
                          ? "border-[#DCE3EE] bg-[#F5F7FA] text-[#0F172A]"
                          : "border-[#94C5E8]/25 bg-[#0D1924] text-[#EBF4FA]"
                      }`}
                    >
                      {st.from}
                    </span>
                    <ArrowRight
                      size={12}
                      className={isClarity ? "text-[#15368A] shrink-0" : "text-[#78D5E3] shrink-0"}
                    />
                    {st.edgeLabel && (
                      <>
                        <span
                          className={`text-[11px] italic ${
                            isClarity ? "text-[#5B677A]" : "text-[#90A8BC]"
                          }`}
                        >
                          {st.edgeLabel}
                        </span>
                        <ArrowRight
                          size={12}
                          className={isClarity ? "text-[#15368A] shrink-0" : "text-[#78D5E3] shrink-0"}
                        />
                      </>
                    )}
                    <span
                      className={`rounded-[6px] border px-2 py-1 font-semibold ${
                        isClarity
                          ? "border-[#15368A]/35 bg-[#EEF2F7] text-[#15368A]"
                          : "border-[#78D5E3]/35 bg-[#0D1924] text-[#78D5E3]"
                      }`}
                    >
                      {st.to}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        }
      } else if (codeBody) {
        blocks.push(
          <pre
            key={`pre-${idx}`}
            className={`my-1.5 rounded-[8px] border p-2.5 text-xs overflow-x-auto font-mono-code ${
              isClarity
                ? "border-[#DCE3EE] bg-[#F5F7FA] text-[#0F172A]"
                : "border-[#94C5E8]/20 bg-[#0D1924] text-[#EBF4FA]"
            }`}
          >
            <code>{codeBody}</code>
          </pre>
        );
      }
      idx = endIdx < lines.length ? endIdx + 1 : lines.length;
      continue;
    }

    // Markdown Table block
    if (
      isTableRow(line) &&
      idx + 1 < lines.length &&
      isTableDivider(lines[idx + 1])
    ) {
      flushList(idx);
      const headers = splitTableCells(line);
      const rows: string[][] = [];
      let rowIdx = idx + 2;
      while (rowIdx < lines.length && isTableRow(lines[rowIdx])) {
        rows.push(splitTableCells(lines[rowIdx]));
        rowIdx += 1;
      }

      blocks.push(
        <div
          key={`tbl-${idx}`}
          className={`my-2 rounded-[9px] border overflow-x-auto ${
            isClarity
              ? "border-[#DCE3EE] bg-[#FFFFFF]"
              : "border-[#94C5E8]/22 bg-[#08131E]/90"
          }`}
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr
                className={
                  isClarity
                    ? "bg-[#F5F7FA] border-b border-[#DCE3EE]"
                    : "bg-[#040B12] border-b border-[#94C5E8]/18"
                }
              >
                {headers.map((cell, ci) => (
                  <th
                    key={ci}
                    className={`px-2.5 py-2 font-semibold whitespace-nowrap ${
                      isClarity ? "text-[#0F172A]" : "text-[#EBF4FA]"
                    }`}
                  >
                    {renderInline(cell, isClarity)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={isClarity ? "divide-y divide-[#DCE3EE]" : "divide-y divide-[#94C5E8]/12"}>
              {rows.map((row, ri) => (
                <tr key={ri} className="align-top">
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      className={`px-2.5 py-2 leading-relaxed ${
                        ci === 0
                          ? isClarity
                            ? "font-semibold text-[#0F172A] bg-[#F8FAFC] min-w-[100px]"
                            : "font-semibold text-[#EBF4FA] bg-[#040B12]/45 min-w-[100px]"
                          : isClarity
                          ? "text-[#334155] min-w-[120px]"
                          : "text-[#BDD0E0] min-w-[120px]"
                      }`}
                    >
                      {renderInline(row[ci] ?? "", isClarity)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

      idx = rowIdx;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(line)) {
      flushList(idx);
      blocks.push(
        <hr
          key={`hr-${idx}`}
          className={`my-2 border-0 border-t ${isClarity ? "border-[#DCE3EE]" : "border-[#94C5E8]/16"}`}
        />
      );
      idx += 1;
      continue;
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const headingCls =
        level <= 2
          ? compact
            ? `text-[15px] font-semibold leading-snug mt-2 first:mt-0 mb-0.5 ${isClarity ? "text-[#0F172A]" : "text-[#EBF4FA]"}`
            : `font-serif-display text-[20px] leading-[1.2] mt-2.5 first:mt-0 mb-0.5 ${isClarity ? "text-[#0F172A]" : "text-[#EBF4FA]"}`
          : level === 3
          ? compact
            ? `text-[13.5px] font-semibold leading-snug mt-2 first:mt-0 ${isClarity ? "text-[#15368A]" : "text-[#7DD3FC]"}`
            : `text-[16px] font-semibold leading-snug mt-2.5 first:mt-0 ${isClarity ? "text-[#0F172A]" : "text-[#EBF4FA]"}`
          : compact
          ? `text-[12.5px] font-semibold leading-snug mt-1.5 first:mt-0 ${isClarity ? "text-[#15368A]" : "text-[#78D5E3]"}`
          : `text-[14px] font-semibold leading-snug mt-2 first:mt-0 ${isClarity ? "text-[#15368A]" : "text-[#7DD3FC]"}`;

      blocks.push(
        <h3 key={`h-${idx}`} className={headingCls}>
          {renderInline(headingText, isClarity)}
        </h3>
      );
      idx += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      flushList(idx);
      blocks.push(
        <blockquote
          key={`bq-${idx}`}
          className={`my-1.5 rounded-[8px] border-l-2 px-3 py-2 ${bodyCls} ${
            isClarity
              ? "border-[#15368A] bg-[#EEF2F7]/85 text-[#0F172A]"
              : "border-[#78D5E3] bg-[#0B1722]/85 text-[#EBF4FA]"
          }`}
        >
          {renderInline(line.slice(2), isClarity)}
        </blockquote>
      );
      idx += 1;
      continue;
    }

    // Bullet lists (- or * or •)
    if (/^([-*•])\s+/.test(line)) {
      if (listItems.length > 0 && listOrdered) flushList(idx);
      listOrdered = false;
      listItems.push({
        text: line.replace(/^([-*•])\s+/, ""),
        nested: indent >= 2,
      });
      idx += 1;
      continue;
    }

    // Numbered lists (1. or 1))
    if (/^\d+[.)]\s+/.test(line)) {
      if (listItems.length > 0 && !listOrdered) flushList(idx);
      listOrdered = true;
      listItems.push({
        text: line.replace(/^\d+[.)]\s+/, ""),
        nested: indent >= 2,
      });
      idx += 1;
      continue;
    }

    flushList(idx);
    const accentCls = !compact ? leadInAccentClass(line, isClarity) : null;
    blocks.push(
      <p
        key={`p-${idx}`}
        className={`m-0 ${bodyCls}${accentCls ? ` pl-3 border-l-2 py-0.5 ${accentCls}` : ""}`}
      >
        {renderInline(line, isClarity)}
      </p>
    );
    idx += 1;
  }
  flushList(lines.length);

  return (
    <div className={`grid ${compact ? "gap-2" : "gap-3"} fade-slide-in`}>
      <div className={`grid ${compact ? "gap-1.5" : "gap-3"}`}>{blocks}</div>

      {sources && sources.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-2 pt-1 border-t ${
            isClarity ? "border-[#DCE3EE]" : "border-[#94C5E8]/12"
          }`}
        >
          {sources.slice(0, 4).map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noreferrer"
              className={
                isClarity
                  ? "inline-flex items-center gap-1 text-[11px] font-medium text-[#15368A] underline underline-offset-2 hover:text-[#0F172A]"
                  : "inline-flex items-center gap-1 text-[11px] font-medium text-[#78D5E3] underline underline-offset-2 hover:text-[#F1F5F9]"
              }
            >
              <span>{src.title}</span>
              <ExternalLink size={10} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
