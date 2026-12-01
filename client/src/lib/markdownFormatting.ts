export type HeadingLevel = 0 | 1 | 2 | 3;

export type HighlightColor = "yellow" | "orange" | "green" | "blue" | "pink" | "none";

export interface FontSizeOption {
  label: string;
  value: string; // e.g. "12px", "14px", "15px", "18px", "22px", "26px"
}

export const FONT_SIZE_OPTIONS: FontSizeOption[] = [
  { label: "Small (12px)", value: "12px" },
  { label: "Compact (14px)", value: "14px" },
  { label: "Normal (15px)", value: "15px" },
  { label: "Medium (18px)", value: "18px" },
  { label: "Large (22px)", value: "22px" },
  { label: "Display (26px)", value: "26px" },
];

export const HIGHLIGHT_COLORS: Array<{
  id: Exclude<HighlightColor, "none">;
  label: string;
  swatch: string;
}> = [
  { id: "yellow", label: "Yellow Highlight", swatch: "#fef08a" },
  { id: "orange", label: "Amber / Orange", swatch: "#fed7aa" },
  { id: "green", label: "Mint Green", swatch: "#bbf7d0" },
  { id: "blue", label: "Sky Blue", swatch: "#bfdbfe" },
  { id: "pink", label: "Rose Pink", swatch: "#fbcfe8" },
];

export interface EditResult {
  nextText: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
}

export interface ActiveFormats {
  heading: HeadingLevel;
  fontSize: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  highlight: HighlightColor;
  listType: "bullet" | "ordered" | "task" | "quote" | null;
}

const FONT_SPAN_OUTER_RE =
  /^<span\s+style=["']font-size:\s*(\d{1,2}px);?\s*["']\s*>([\s\S]*)<\/span>$/i;
const MARK_COLOR_OUTER_RE =
  /^<mark\s+data-color=["'](yellow|orange|green|blue|pink)["']\s*>([\s\S]*)<\/mark>$/i;

function splitWhitespaceEdges(raw: string): {
  leading: string;
  core: string;
  trailing: string;
} {
  const leadingMatch = raw.match(/^\s*/);
  const trailingMatch = raw.match(/\s*$/);
  const leading = leadingMatch ? leadingMatch[0] : "";
  const trailing = trailingMatch ? trailingMatch[0] : "";
  const coreEnd = trailing.length > 0 ? raw.length - trailing.length : raw.length;
  const core = raw.slice(leading.length, Math.max(leading.length, coreEnd));
  return { leading, core, trailing };
}

function isItalicMatchAtBoundary(
  before: string,
  after: string,
  marker: string
): boolean {
  if (marker !== "*") return true;
  // Ensure we aren't matching half of a ** bold wrapper
  const beforeDouble = before.endsWith("**") && !before.endsWith("***");
  const afterDouble = after.startsWith("**") && !after.startsWith("***");
  return !(beforeDouble && afterDouble);
}

/**
 * Toggle symmetric Markdown/inline tags (`**`, `*`, `<u>`, `~~`, `==`, `` ` ``)
 * on the current selection, preserving inner selection for easy stacked styling.
 */
export function toggleInlineWrapper(
  text: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string,
  placeholder: string
): EditResult {
  if (start === end) {
    // Check if cursor sits immediately between prefix and suffix
    const before = text.slice(Math.max(0, start - prefix.length), start);
    const after = text.slice(end, end + suffix.length);
    if (
      before === prefix &&
      after === suffix &&
      isItalicMatchAtBoundary(
        text.slice(0, start),
        text.slice(end),
        prefix
      )
    ) {
      const nextText =
        text.slice(0, start - prefix.length) + text.slice(end + suffix.length);
      const pos = start - prefix.length;
      return { nextText, nextSelectionStart: pos, nextSelectionEnd: pos };
    }

    const insertion = `${prefix}${placeholder}${suffix}`;
    const nextText = text.slice(0, start) + insertion + text.slice(end);
    return {
      nextText,
      nextSelectionStart: start + prefix.length,
      nextSelectionEnd: start + prefix.length + placeholder.length,
    };
  }

  const selected = text.slice(start, end);
  const { leading, core, trailing } = splitWhitespaceEdges(selected);
  const coreStart = start + leading.length;
  const coreEnd = end - trailing.length;

  // Case 1: Selected text itself includes delimiters (e.g. `**hello**`)
  if (
    core.startsWith(prefix) &&
    core.endsWith(suffix) &&
    core.length >= prefix.length + suffix.length &&
    !(prefix === "*" && core.startsWith("**") && core.endsWith("**") && !core.startsWith("***"))
  ) {
    const inner = core.slice(prefix.length, core.length - suffix.length);
    const nextText =
      text.slice(0, coreStart) + inner + text.slice(coreEnd);
    return {
      nextText,
      nextSelectionStart: coreStart,
      nextSelectionEnd: coreStart + inner.length,
    };
  }

  // Case 2: Surrounding characters right outside selection are the delimiters
  const beforeSlice = text.slice(0, coreStart);
  const afterSlice = text.slice(coreEnd);
  if (
    beforeSlice.endsWith(prefix) &&
    afterSlice.startsWith(suffix) &&
    isItalicMatchAtBoundary(beforeSlice, afterSlice, prefix)
  ) {
    const nextText =
      text.slice(0, coreStart - prefix.length) +
      core +
      text.slice(coreEnd + suffix.length);
    return {
      nextText,
      nextSelectionStart: coreStart - prefix.length,
      nextSelectionEnd: coreStart - prefix.length + core.length,
    };
  }

  // Case 3: Wrap trimmed selection
  const target = core || placeholder;
  const wrapped = `${prefix}${target}${suffix}`;
  const nextText = text.slice(0, coreStart) + wrapped + text.slice(coreEnd);
  return {
    nextText,
    nextSelectionStart: coreStart + prefix.length,
    nextSelectionEnd: coreStart + prefix.length + target.length,
  };
}

/**
 * Wrap, update, or remove a font-size span around the selected text.
 * `"15px"` removes custom font sizing and reverts to body size.
 */
export function applyFontSize(
  text: string,
  start: number,
  end: number,
  fontSize: string
): EditResult {
  const isReset = fontSize === "15px" || fontSize === "default";

  if (start === end) {
    if (isReset) {
      return { nextText: text, nextSelectionStart: start, nextSelectionEnd: end };
    }
    const placeholder = "sized text";
    const snippet = `<span style="font-size: ${fontSize}">${placeholder}</span>`;
    const nextText = text.slice(0, start) + snippet + text.slice(end);
    const offset = snippet.indexOf(placeholder);
    return {
      nextText,
      nextSelectionStart: start + offset,
      nextSelectionEnd: start + offset + placeholder.length,
    };
  }

  const selected = text.slice(start, end);
  const { leading, core, trailing } = splitWhitespaceEdges(selected);
  const coreStart = start + leading.length;
  const coreEnd = end - trailing.length;

  // Check if selected text itself is a font-size span
  const innerMatch = core.match(FONT_SPAN_OUTER_RE);
  if (innerMatch) {
    const content = innerMatch[2];
    if (isReset) {
      const nextText = text.slice(0, coreStart) + content + text.slice(coreEnd);
      return {
        nextText,
        nextSelectionStart: coreStart,
        nextSelectionEnd: coreStart + content.length,
      };
    }
    const openTag = `<span style="font-size: ${fontSize}">`;
    const replacement = `${openTag}${content}</span>`;
    const nextText = text.slice(0, coreStart) + replacement + text.slice(coreEnd);
    return {
      nextText,
      nextSelectionStart: coreStart + openTag.length,
      nextSelectionEnd: coreStart + openTag.length + content.length,
    };
  }

  // Check if immediately wrapped by an outer `<span style="font-size: ...">...</span>`
  const before = text.slice(0, coreStart);
  const after = text.slice(coreEnd);
  const outerOpenMatch = before.match(
    /<span\s+style=["']font-size:\s*\d{1,2}px;?\s*["']\s*>$/i
  );
  if (outerOpenMatch && after.startsWith("</span>")) {
    const outerStart = coreStart - outerOpenMatch[0].length;
    const outerEnd = coreEnd + "</span>".length;
    if (isReset) {
      const nextText = text.slice(0, outerStart) + core + text.slice(outerEnd);
      return {
        nextText,
        nextSelectionStart: outerStart,
        nextSelectionEnd: outerStart + core.length,
      };
    }
    const openTag = `<span style="font-size: ${fontSize}">`;
    const replacement = `${openTag}${core}</span>`;
    const nextText = text.slice(0, outerStart) + replacement + text.slice(outerEnd);
    return {
      nextText,
      nextSelectionStart: outerStart + openTag.length,
      nextSelectionEnd: outerStart + openTag.length + core.length,
    };
  }

  if (isReset) {
    return { nextText: text, nextSelectionStart: start, nextSelectionEnd: end };
  }

  const target = core || "sized text";
  const openTag = `<span style="font-size: ${fontSize}">`;
  const replacement = `${openTag}${target}</span>`;
  const nextText = text.slice(0, coreStart) + replacement + text.slice(coreEnd);
  return {
    nextText,
    nextSelectionStart: coreStart + openTag.length,
    nextSelectionEnd: coreStart + openTag.length + target.length,
  };
}

/**
 * Apply, switch color, or remove text highlighting.
 * Uses `==text==` for standard yellow highlight and `<mark data-color="...">text</mark>`
 * for alternate highlight colors.
 */
export function applyHighlight(
  text: string,
  start: number,
  end: number,
  color: HighlightColor
): EditResult {
  if (start === end) {
    if (color === "none") {
      return { nextText: text, nextSelectionStart: start, nextSelectionEnd: end };
    }
    if (color === "yellow") {
      return toggleInlineWrapper(text, start, end, "==", "==", "highlighted text");
    }
    const openTag = `<mark data-color="${color}">`;
    const placeholder = "highlighted text";
    const snippet = `${openTag}${placeholder}</mark>`;
    const nextText = text.slice(0, start) + snippet + text.slice(end);
    return {
      nextText,
      nextSelectionStart: start + openTag.length,
      nextSelectionEnd: start + openTag.length + placeholder.length,
    };
  }

  const selected = text.slice(start, end);
  const { leading, core, trailing } = splitWhitespaceEdges(selected);
  const coreStart = start + leading.length;
  const coreEnd = end - trailing.length;

  // Check if selected text itself is `==...==` or `<mark ...>...</mark>`
  let unwrappedCore: string | null = null;
  let existingColor: HighlightColor | null = null;
  if (core.startsWith("==") && core.endsWith("==") && core.length >= 4) {
    unwrappedCore = core.slice(2, -2);
    existingColor = "yellow";
  } else {
    const m = core.match(MARK_COLOR_OUTER_RE);
    if (m) {
      unwrappedCore = m[2];
      existingColor = m[1].toLowerCase() as HighlightColor;
    }
  }

  if (unwrappedCore !== null) {
    if (color === "none" || color === existingColor) {
      const nextText = text.slice(0, coreStart) + unwrappedCore + text.slice(coreEnd);
      return {
        nextText,
        nextSelectionStart: coreStart,
        nextSelectionEnd: coreStart + unwrappedCore.length,
      };
    }
    const openTag = color === "yellow" ? "==" : `<mark data-color="${color}">`;
    const closeTag = color === "yellow" ? "==" : "</mark>";
    const replacement = `${openTag}${unwrappedCore}${closeTag}`;
    const nextText = text.slice(0, coreStart) + replacement + text.slice(coreEnd);
    return {
      nextText,
      nextSelectionStart: coreStart + openTag.length,
      nextSelectionEnd: coreStart + openTag.length + unwrappedCore.length,
    };
  }

  // Check outer delimiters wrapping the selection
  const before = text.slice(0, coreStart);
  const after = text.slice(coreEnd);

  if (before.endsWith("==") && after.startsWith("==")) {
    const outerStart = coreStart - 2;
    const outerEnd = coreEnd + 2;
    if (color === "none" || color === "yellow") {
      const nextText = text.slice(0, outerStart) + core + text.slice(outerEnd);
      return {
        nextText,
        nextSelectionStart: outerStart,
        nextSelectionEnd: outerStart + core.length,
      };
    }
    const openTag = `<mark data-color="${color}">`;
    const replacement = `${openTag}${core}</mark>`;
    const nextText = text.slice(0, outerStart) + replacement + text.slice(outerEnd);
    return {
      nextText,
      nextSelectionStart: outerStart + openTag.length,
      nextSelectionEnd: outerStart + openTag.length + core.length,
    };
  }

  const outerMarkMatch = before.match(
    /<mark\s+data-color=["'](yellow|orange|green|blue|pink)["']\s*>$/i
  );
  if (outerMarkMatch && after.startsWith("</mark>")) {
    const existingOuter = outerMarkMatch[1].toLowerCase() as HighlightColor;
    const outerStart = coreStart - outerMarkMatch[0].length;
    const outerEnd = coreEnd + "</mark>".length;
    if (color === "none" || color === existingOuter) {
      const nextText = text.slice(0, outerStart) + core + text.slice(outerEnd);
      return {
        nextText,
        nextSelectionStart: outerStart,
        nextSelectionEnd: outerStart + core.length,
      };
    }
    const openTag = color === "yellow" ? "==" : `<mark data-color="${color}">`;
    const closeTag = color === "yellow" ? "==" : "</mark>";
    const replacement = `${openTag}${core}${closeTag}`;
    const nextText = text.slice(0, outerStart) + replacement + text.slice(outerEnd);
    return {
      nextText,
      nextSelectionStart: outerStart + openTag.length,
      nextSelectionEnd: outerStart + openTag.length + core.length,
    };
  }

  if (color === "none") {
    return { nextText: text, nextSelectionStart: start, nextSelectionEnd: end };
  }

  const openTag = color === "yellow" ? "==" : `<mark data-color="${color}">`;
  const closeTag = color === "yellow" ? "==" : "</mark>";
  const target = core || "highlighted text";
  const replacement = `${openTag}${target}${closeTag}`;
  const nextText = text.slice(0, coreStart) + replacement + text.slice(coreEnd);
  return {
    nextText,
    nextSelectionStart: coreStart + openTag.length,
    nextSelectionEnd: coreStart + openTag.length + target.length,
  };
}

function getLineBounds(text: string, start: number, end: number): {
  lineStart: number;
  lineEnd: number;
} {
  const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const searchFrom = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const rawEnd = text.indexOf("\n", searchFrom);
  const lineEnd = rawEnd === -1 ? text.length : rawEnd;
  return { lineStart, lineEnd };
}

/**
 * Set heading level (`#`, `##`, `###`, or `0` for normal paragraph) on all lines
 * overlapping the selection.
 */
export function applyHeadingLevel(
  text: string,
  start: number,
  end: number,
  level: HeadingLevel
): EditResult {
  const { lineStart, lineEnd } = getLineBounds(text, start, end);
  const block = text.slice(lineStart, lineEnd);
  const lines = block.split("\n");

  const updatedLines = lines.map((line) => {
    const clean = line.replace(/^#{1,6}\s+/, "");
    if (level === 0) return clean;
    const prefix = "#".repeat(level) + " ";
    return clean.trim().length > 0 ? `${prefix}${clean}` : `${prefix}Heading ${level}`;
  });

  const replacement = updatedLines.join("\n");
  const nextText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
  return {
    nextText,
    nextSelectionStart: lineStart,
    nextSelectionEnd: lineStart + replacement.length,
  };
}

/**
 * Toggle bullet (`- `), numbered (`1. `), task (`- [ ] `), or quote (`> `) prefix
 * across selected lines.
 */
export function toggleLineBlock(
  text: string,
  start: number,
  end: number,
  kind: "bullet" | "ordered" | "task" | "quote"
): EditResult {
  const { lineStart, lineEnd } = getLineBounds(text, start, end);
  const block = text.slice(lineStart, lineEnd);
  const lines = block.split("\n");

  const hasTargetPrefix = (line: string): boolean => {
    if (kind === "bullet") return /^-\s+(?!\[[ xX]\])/.test(line);
    if (kind === "ordered") return /^\d+\.\s+/.test(line);
    if (kind === "task") return /^-\s+\[[ xX]\]\s+/.test(line);
    return /^>\s+/.test(line);
  };

  const stripAnyBlockPrefix = (line: string): string =>
    line
      .replace(/^-\s+\[[ xX]\]\s+/, "")
      .replace(/^[-*]\s+/, "")
      .replace(/^\d+\.\s+/, "")
      .replace(/^>\s+/, "");

  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const shouldRemove =
    nonEmpty.length > 0 && nonEmpty.every((l) => hasTargetPrefix(l));

  const updated = lines.map((line, idx) => {
    if (shouldRemove) {
      return stripAnyBlockPrefix(line);
    }
    const clean = stripAnyBlockPrefix(line);
    const content = clean.trim().length > 0 ? clean : kind === "quote" ? "Important note" : "List item";
    if (kind === "bullet") return `- ${content}`;
    if (kind === "ordered") return `${idx + 1}. ${content}`;
    if (kind === "task") return `- [ ] ${content}`;
    return `> ${content}`;
  });

  const replacement = updated.join("\n");
  const nextText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
  return {
    nextText,
    nextSelectionStart: lineStart,
    nextSelectionEnd: lineStart + replacement.length,
  };
}

/**
 * Insert a Markdown link around selected text.
 */
export function insertMarkdownLink(
  text: string,
  start: number,
  end: number,
  urlInput?: string
): EditResult {
  const selected = start < end ? text.slice(start, end) : "";
  const { leading, core, trailing } = splitWhitespaceEdges(selected);
  const coreStart = start + leading.length;
  const coreEnd = end - trailing.length;
  const label = core || "link text";
  const url = urlInput && urlInput.trim() ? urlInput.trim() : "https://";
  const snippet = `[${label}](${url})`;
  const nextText = text.slice(0, coreStart) + snippet + text.slice(coreEnd);

  // Highlight URL so user can type or replace URL right away if placeholder
  const urlStart = coreStart + label.length + 3;
  return {
    nextText,
    nextSelectionStart: urlStart,
    nextSelectionEnd: urlStart + url.length,
  };
}

/**
 * Insert horizontal divider cleanly on its own block.
 */
export function insertDivider(
  text: string,
  start: number,
  end: number
): EditResult {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const leadingNewlines =
    before.length === 0 ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trailingNewlines =
    after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const insertion = `${leadingNewlines}---${trailingNewlines}`;
  const nextText = before + insertion + after;
  const pos = before.length + insertion.length;
  return { nextText, nextSelectionStart: pos, nextSelectionEnd: pos };
}

/**
 * Strip formatting syntax from the currently selected text or lines.
 */
export function clearFormattingInSelection(
  text: string,
  start: number,
  end: number
): EditResult {
  if (start === end) {
    const { lineStart, lineEnd } = getLineBounds(text, start, end);
    const line = text.slice(lineStart, lineEnd);
    const cleaned = stripMarkdownAndTags(line, true);
    const nextText = text.slice(0, lineStart) + cleaned + text.slice(lineEnd);
    return {
      nextText,
      nextSelectionStart: lineStart,
      nextSelectionEnd: lineStart + cleaned.length,
    };
  }

  const selected = text.slice(start, end);
  const cleaned = stripMarkdownAndTags(selected, true);
  const nextText = text.slice(0, start) + cleaned + text.slice(end);
  return {
    nextText,
    nextSelectionStart: start,
    nextSelectionEnd: start + cleaned.length,
  };
}

export function stripMarkdownAndTags(raw: string, stripLinePrefixes = false): string {
  let out = raw;
  if (stripLinePrefixes) {
    out = out
      .split("\n")
      .map((l) =>
        l
          .replace(/^#{1,6}\s+/, "")
          .replace(/^>\s+/, "")
          .replace(/^-\s+\[[ xX]\]\s+/, "")
          .replace(/^[-*]\s+/, "")
          .replace(/^\d+\.\s+/, "")
      )
      .join("\n");
  }
  return out
    .replace(/<\/?(u|mark|span)(\s+[^>]*)?>/gi, "")
    .replace(/==([^=]+)==/g, "$1")
    .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");
}

/**
 * Inspect current cursor / selection to illuminate active formatting controls in the toolbar.
 */
export function detectActiveFormats(
  text: string,
  start: number,
  end: number
): ActiveFormats {
  const { lineStart, lineEnd } = getLineBounds(text, start, end);
  const currentLine = text.slice(lineStart, lineEnd);

  let heading: HeadingLevel = 0;
  if (/^###\s+/.test(currentLine)) heading = 3;
  else if (/^##\s+/.test(currentLine)) heading = 2;
  else if (/^#\s+/.test(currentLine)) heading = 1;

  let listType: ActiveFormats["listType"] = null;
  if (/^-\s+\[[ xX]\]\s+/.test(currentLine)) listType = "task";
  else if (/^[-*]\s+/.test(currentLine)) listType = "bullet";
  else if (/^\d+\.\s+/.test(currentLine)) listType = "ordered";
  else if (/^>\s+/.test(currentLine)) listType = "quote";

  const selected = text.slice(start, end);
  const before = text.slice(0, start);
  const after = text.slice(end);
  const contextLine = `${before.slice(lineStart)}__SEL__${selected}__SEL__${after.slice(
    0,
    Math.max(0, lineEnd - end)
  )}`;

  const hasBold =
    (selected.startsWith("**") && selected.endsWith("**") && selected.length >= 4) ||
    (before.endsWith("**") && after.startsWith("**")) ||
    /\*\*[^*]*__SEL__[^*]*__SEL__[^*]*\*\*/.test(contextLine);

  const hasItalic =
    (selected.startsWith("*") && !selected.startsWith("**") && selected.endsWith("*")) ||
    (before.endsWith("*") && !before.endsWith("**") && after.startsWith("*") && !after.startsWith("**"));

  const hasUnderline =
    /^<u>[\s\S]*<\/u>$/i.test(selected) ||
    (before.toLowerCase().endsWith("<u>") && after.toLowerCase().startsWith("</u>")) ||
    /<u>[\s\S]*__SEL__[\s\S]*__SEL__[\s\S]*<\/u>/i.test(contextLine);

  const hasStrike =
    (selected.startsWith("~~") && selected.endsWith("~~") && selected.length >= 4) ||
    (before.endsWith("~~") && after.startsWith("~~"));

  const hasCode =
    (selected.startsWith("`") && selected.endsWith("`") && selected.length >= 2) ||
    (before.endsWith("`") && after.startsWith("`"));

  let highlight: HighlightColor = "none";
  if (
    (selected.startsWith("==") && selected.endsWith("==") && selected.length >= 4) ||
    (before.endsWith("==") && after.startsWith("==")) ||
    /==[^=]*__SEL__[^=]*__SEL__[^=]*==/.test(contextLine)
  ) {
    highlight = "yellow";
  } else {
    const selMark = selected.match(MARK_COLOR_OUTER_RE);
    const wrapMark = before.match(
      /<mark\s+data-color=["'](yellow|orange|green|blue|pink)["']\s*>$/i
    );
    if (selMark) highlight = selMark[1].toLowerCase() as HighlightColor;
    else if (wrapMark && after.toLowerCase().startsWith("</mark>")) {
      highlight = wrapMark[1].toLowerCase() as HighlightColor;
    }
  }

  let fontSize = "15px";
  const spanSelMatch = selected.match(FONT_SPAN_OUTER_RE);
  const spanWrapMatch = before.match(
    /<span\s+style=["']font-size:\s*(\d{1,2}px);?\s*["']\s*>$/i
  );
  if (spanSelMatch) {
    fontSize = spanSelMatch[1];
  } else if (spanWrapMatch && after.toLowerCase().startsWith("</span>")) {
    fontSize = spanWrapMatch[1];
  } else {
    const ctxSpanMatch = contextLine.match(
      /<span\s+style=["']font-size:\s*(\d{1,2}px);?\s*["']\s*>[^<]*__SEL__/i
    );
    if (ctxSpanMatch && /__SEL__[^<]*<\/span>/i.test(contextLine)) {
      fontSize = ctxSpanMatch[1];
    }
  }

  return {
    heading,
    fontSize,
    bold: hasBold,
    italic: hasItalic,
    underline: hasUnderline,
    strike: hasStrike,
    code: hasCode,
    highlight,
    listType,
  };
}
