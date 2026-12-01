"use client";

import React from "react";
import styles from "./MarkdownNotificationBody.module.css";

interface MarkdownNotificationBodyProps {
  content: string;
  compact?: boolean;
  className?: string;
}

type TokenMatch = {
  index: number;
  length: number;
  render: (key: string) => React.ReactNode;
};

function sanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }
  return null;
}

function getMarkClass(color?: string): string {
  switch ((color || "yellow").toLowerCase()) {
    case "orange":
      return styles.markOrange;
    case "green":
      return styles.markGreen;
    case "blue":
      return styles.markBlue;
    case "pink":
      return styles.markPink;
    default:
      return styles.markYellow;
  }
}

function findMatchingClose(
  input: string,
  from: number,
  openTagPrefix: RegExp,
  closeTag: string
): number {
  let depth = 1;
  let cursor = from;
  while (cursor < input.length) {
    const nextClose = input.indexOf(closeTag, cursor);
    if (nextClose === -1) return -1;

    const sliceBetween = input.slice(cursor, nextClose);
    const nestedOpenMatch = sliceBetween.match(openTagPrefix);
    if (nestedOpenMatch && nestedOpenMatch.index !== undefined) {
      depth += 1;
      cursor = cursor + nestedOpenMatch.index + nestedOpenMatch[0].length;
    } else {
      depth -= 1;
      if (depth === 0) return nextClose;
      cursor = nextClose + closeTag.length;
    }
  }
  return -1;
}

function findSingleItalicMatch(input: string): {
  index: number;
  length: number;
  inner: string;
} | null {
  for (let idx = 0; idx < input.length; idx++) {
    if (
      input[idx] === "*" &&
      input[idx - 1] !== "*" &&
      input[idx + 1] !== "*"
    ) {
      for (let end = idx + 1; end < input.length; end++) {
        if (input[end] === "\n") break;
        if (
          input[end] === "*" &&
          input[end - 1] !== "*" &&
          input[end + 1] !== "*" &&
          end > idx + 1
        ) {
          return {
            index: idx,
            length: end - idx + 1,
            inner: input.slice(idx + 1, end),
          };
        }
      }
    }
  }
  return null;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let tokenIdx = 0;

  while (cursor < text.length) {
    const rest = text.slice(cursor);
    const candidates: TokenMatch[] = [];

    // 1. <span style="font-size: XXpx">...</span>
    const spanOpen = rest.match(/<span\s+style=["']font-size:\s*(\d{1,2})px;?\s*["']\s*>/i);
    if (spanOpen && spanOpen.index !== undefined) {
      const px = Math.min(36, Math.max(10, parseInt(spanOpen[1], 10)));
      const innerStart = spanOpen.index + spanOpen[0].length;
      const closeIdx = findMatchingClose(
        rest,
        innerStart,
        /<span\s+style=["']font-size:\s*\d{1,2}px;?\s*["']\s*>/i,
        "</span>"
      );
      if (closeIdx !== -1) {
        const inner = rest.slice(innerStart, closeIdx);
        candidates.push({
          index: spanOpen.index,
          length: closeIdx + "</span>".length - spanOpen.index,
          render: (key) => (
            <span key={key} style={{ fontSize: `${px}px`, lineHeight: 1.35 }}>
              {renderInline(inner, `${key}-sp`)}
            </span>
          ),
        });
      }
    }

    // 2. <mark data-color="...">...</mark>
    const markOpen = rest.match(
      /<mark\s+data-color=["'](yellow|orange|green|blue|pink)["']\s*>/i
    );
    if (markOpen && markOpen.index !== undefined) {
      const color = markOpen[1];
      const innerStart = markOpen.index + markOpen[0].length;
      const closeIdx = findMatchingClose(
        rest,
        innerStart,
        /<mark\s+data-color=["'](?:yellow|orange|green|blue|pink)["']\s*>/i,
        "</mark>"
      );
      if (closeIdx !== -1) {
        const inner = rest.slice(innerStart, closeIdx);
        candidates.push({
          index: markOpen.index,
          length: closeIdx + "</mark>".length - markOpen.index,
          render: (key) => (
            <mark key={key} className={getMarkClass(color)}>
              {renderInline(inner, `${key}-mk`)}
            </mark>
          ),
        });
      }
    }

    // 3. <u>...</u>
    const uOpen = rest.match(/<u>/i);
    if (uOpen && uOpen.index !== undefined) {
      const innerStart = uOpen.index + 3;
      const closeIdx = rest.toLowerCase().indexOf("</u>", innerStart);
      if (closeIdx !== -1) {
        const inner = rest.slice(innerStart, closeIdx);
        candidates.push({
          index: uOpen.index,
          length: closeIdx + 4 - uOpen.index,
          render: (key) => (
            <u key={key}>{renderInline(inner, `${key}-u`)}</u>
          ),
        });
      }
    }

    // 4. Highlight ==...==
    const hlMatch = rest.match(/==([^\n=]+?)==/);
    if (hlMatch && hlMatch.index !== undefined) {
      candidates.push({
        index: hlMatch.index,
        length: hlMatch[0].length,
        render: (key) => (
          <mark key={key} className={styles.markYellow}>
            {renderInline(hlMatch[1], `${key}-hl`)}
          </mark>
        ),
      });
    }

    // 5. Bold + Italic ***...***
    const biMatch = rest.match(/\*\*\*([^\n]+?)\*\*\*/);
    if (biMatch && biMatch.index !== undefined) {
      candidates.push({
        index: biMatch.index,
        length: biMatch[0].length,
        render: (key) => (
          <strong key={key}>
            <em>{renderInline(biMatch[1], `${key}-bi`)}</em>
          </strong>
        ),
      });
    }

    // 6. Bold **...**
    const bMatch = rest.match(/\*\*([^\n]+?)\*\*/);
    if (bMatch && bMatch.index !== undefined) {
      candidates.push({
        index: bMatch.index,
        length: bMatch[0].length,
        render: (key) => (
          <strong key={key} style={{ fontWeight: 700, color: "#0f172a" }}>
            {renderInline(bMatch[1], `${key}-b`)}
          </strong>
        ),
      });
    }

    // 7. Strikethrough ~~...~~
    const sMatch = rest.match(/~~([^\n~]+?)~~/);
    if (sMatch && sMatch.index !== undefined) {
      candidates.push({
        index: sMatch.index,
        length: sMatch[0].length,
        render: (key) => (
          <del key={key}>{renderInline(sMatch[1], `${key}-s`)}</del>
        ),
      });
    }

    // 8. Italic *...* (single asterisk without ES2018 lookbehind)
    const iMatch = findSingleItalicMatch(rest);
    if (iMatch) {
      candidates.push({
        index: iMatch.index,
        length: iMatch.length,
        render: (key) => (
          <em key={key}>{renderInline(iMatch.inner, `${key}-i`)}</em>
        ),
      });
    }

    // 9. Inline code `...`
    const cMatch = rest.match(/`([^`\n]+?)`/);
    if (cMatch && cMatch.index !== undefined) {
      candidates.push({
        index: cMatch.index,
        length: cMatch[0].length,
        render: (key) => (
          <code key={key} className={styles.inlineCode}>
            {cMatch[1]}
          </code>
        ),
      });
    }

    // 10. Link [label](url)
    const lMatch = rest.match(/\[([^\]]+?)\]\(([^)\s]+)\)/);
    if (lMatch && lMatch.index !== undefined) {
      const safeHref = sanitizeUrl(lMatch[2]);
      candidates.push({
        index: lMatch.index,
        length: lMatch[0].length,
        render: (key) =>
          safeHref ? (
            <a
              key={key}
              href={safeHref}
              target={safeHref.startsWith("http") ? "_blank" : undefined}
              rel={safeHref.startsWith("http") ? "noopener noreferrer" : undefined}
              className={styles.link}
            >
              {renderInline(lMatch[1], `${key}-lnk`)}
            </a>
          ) : (
            <span key={key}>{lMatch[1]}</span>
          ),
      });
    }

    if (candidates.length === 0) {
      nodes.push(rest);
      break;
    }

    // Pick earliest match (longer token wins ties)
    candidates.sort((a, b) => a.index - b.index || b.length - a.length);
    const winner = candidates[0];

    if (winner.index > 0) {
      nodes.push(rest.slice(0, winner.index));
    }

    nodes.push(winner.render(`${keyPrefix}-${tokenIdx++}`));
    cursor += winner.index + winner.length;
  }

  return nodes;
}

function isBlockStart(line: string): boolean {
  const t = line.trim();
  return (
    t === "" ||
    /^#{1,4}\s+/.test(t) ||
    /^```/.test(t) ||
    /^(-{3,}|\*{3,})$/.test(t) ||
    /^>\s*/.test(t) ||
    /^-\s+\[[ xX]\]\s+/.test(t) ||
    /^[-*]\s+/.test(t) ||
    /^\d+\.\s+/.test(t)
  );
}

export default function MarkdownNotificationBody({
  content,
  compact = false,
  className,
}: MarkdownNotificationBodyProps) {
  const normalized = (content || "").replace(/\r\n/g, "\n");
  if (!normalized.trim()) return null;

  const lines = normalized.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }

    // Fenced code block ```
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push(
        <pre key={`b-${blockKey++}`} className={styles.codeBlock}>
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Headings # ... ####
    const headingMatch = line.match(/^\s*(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const bodyText = headingMatch[2];
      const key = `b-${blockKey++}`;
      const children = renderInline(bodyText, key);
      if (level === 1) blocks.push(<h1 key={key} className={styles.h1}>{children}</h1>);
      else if (level === 2) blocks.push(<h2 key={key} className={styles.h2}>{children}</h2>);
      else if (level === 3) blocks.push(<h3 key={key} className={styles.h3}>{children}</h3>);
      else blocks.push(<h4 key={key} className={styles.h4}>{children}</h4>);
      i += 1;
      continue;
    }

    // Horizontal divider
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push(<hr key={`b-${blockKey++}`} className={styles.divider} />);
      i += 1;
      continue;
    }

    // Blockquote
    if (/^\s*>\s*/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s*/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <blockquote key={key} className={styles.blockquote}>
          {quoteLines.map((ql, idx) => (
            <React.Fragment key={`${key}-q-${idx}`}>
              {renderInline(ql, `${key}-q-${idx}`)}
              {idx < quoteLines.length - 1 ? <br /> : null}
            </React.Fragment>
          ))}
        </blockquote>
      );
      continue;
    }

    // Task checklist `- [ ] ` / `- [x] `
    if (/^\s*-\s+\[[ xX]\]\s+/.test(line)) {
      const tasks: Array<{ checked: boolean; text: string }> = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*-\s+\[([ xX])\]\s+(.*)$/);
        if (!m) break;
        tasks.push({ checked: m[1].toLowerCase() === "x", text: m[2] });
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <ul key={key} className={styles.taskList}>
          {tasks.map((t, idx) => (
            <li key={`${key}-t-${idx}`} className={styles.taskItem}>
              <span
                className={`${styles.taskBox} ${
                  t.checked ? styles.taskBoxChecked : ""
                }`}
                aria-hidden="true"
              >
                {t.checked ? "✓" : ""}
              </span>
              <span
                style={
                  t.checked
                    ? { textDecoration: "line-through", color: "#94a3b8" }
                    : undefined
                }
              >
                {renderInline(t.text, `${key}-ti-${idx}`)}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Unordered list `- ` or `* `
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+(?!\[[ xX]\])/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <ul key={key} className={styles.ulList}>
          {items.map((item, idx) => (
            <li key={`${key}-u-${idx}`}>
              {renderInline(item, `${key}-ui-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list `1. `
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <ol key={key} className={styles.olList}>
          {items.map((item, idx) => (
            <li key={`${key}-o-${idx}`}>
              {renderInline(item, `${key}-oi-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (preserve soft line breaks inside a contiguous paragraph block)
    const paraLines: string[] = [];
    while (i < lines.length && !isBlockStart(lines[i])) {
      paraLines.push(lines[i]);
      i += 1;
    }
    if (paraLines.length === 0) {
      paraLines.push(line);
      i += 1;
    }
    const key = `b-${blockKey++}`;
    blocks.push(
      <p key={key} className={styles.paragraph}>
        {paraLines.map((pl, idx) => (
          <React.Fragment key={`${key}-p-${idx}`}>
            {renderInline(pl, `${key}-pl-${idx}`)}
            {idx < paraLines.length - 1 ? <br /> : null}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return (
    <div
      className={`${compact ? styles.markdownCompact : styles.markdownRoot} ${
        className || ""
      }`.trim()}
    >
      {blocks}
    </div>
  );
}
