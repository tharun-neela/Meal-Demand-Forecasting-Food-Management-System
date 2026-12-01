"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./MarkdownEditor.module.css";
import MarkdownNotificationBody from "./MarkdownNotificationBody";
import {
  ActiveFormats,
  applyFontSize,
  applyHeadingLevel,
  applyHighlight,
  clearFormattingInSelection,
  detectActiveFormats,
  EditResult,
  FONT_SIZE_OPTIONS,
  HeadingLevel,
  HIGHLIGHT_COLORS,
  HighlightColor,
  insertDivider,
  insertMarkdownLink,
  toggleInlineWrapper,
  toggleLineBlock,
} from "../lib/markdownFormatting";

export type EditorViewMode = "write" | "split" | "preview";

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  defaultViewMode?: EditorViewMode;
  minHeight?: number;
}

export default function MarkdownEditor({
  id = "markdown-notification-body",
  value,
  onChange,
  placeholder = "Write the notification body using Markdown... Select any text and use the toolbar above to change heading, font size, bold, italic, underline, or highlight.",
  defaultViewMode = "split",
  minHeight = 230,
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const highlightMenuRef = useRef<HTMLDivElement>(null);
  const linkMenuRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<EditorViewMode>(defaultViewMode);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [activeHighlightColor, setActiveHighlightColor] =
    useState<Exclude<HighlightColor, "none">>("yellow");
  const [showLinkMenu, setShowLinkMenu] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("https://");

  const syncSelection = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const range = {
      start: el.selectionStart ?? 0,
      end: el.selectionEnd ?? 0,
    };
    selectionRef.current = range;
    setSelectionRange(range);
  }, []);

  const applyEditResult = useCallback(
    (result: EditResult) => {
      onChange(result.nextText);
      const nextRange = {
        start: result.nextSelectionStart,
        end: result.nextSelectionEnd,
      };
      selectionRef.current = nextRange;
      setSelectionRange(nextRange);

      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(nextRange.start, nextRange.end);
      });
    },
    [onChange]
  );

  // Close popovers on outside click
  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        showHighlightMenu &&
        highlightMenuRef.current &&
        !highlightMenuRef.current.contains(target)
      ) {
        setShowHighlightMenu(false);
      }
      if (showLinkMenu && linkMenuRef.current && !linkMenuRef.current.contains(target)) {
        setShowLinkMenu(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [showHighlightMenu, showLinkMenu]);

  const activeFormats: ActiveFormats = useMemo(
    () => detectActiveFormats(value, selectionRange.start, selectionRange.end),
    [value, selectionRange.start, selectionRange.end]
  );

  const selectedCharCount = Math.max(0, selectionRange.end - selectionRange.start);
  const wordCount = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [value]);

  const handleHeadingChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const level = Number(e.target.value) as HeadingLevel;
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(applyHeadingLevel(value, start, end, level));
  };

  const handleFontSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const size = e.target.value;
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(applyFontSize(value, start, end, size));
  };

  const handleInlineToggle = (
    prefix: string,
    suffix: string,
    placeholderText: string
  ) => {
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(
      toggleInlineWrapper(value, start, end, prefix, suffix, placeholderText)
    );
  };

  const handleHighlightApply = (color: HighlightColor) => {
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    if (color !== "none") {
      setActiveHighlightColor(color);
    }
    setShowHighlightMenu(false);
    applyEditResult(applyHighlight(value, start, end, color));
  };

  const handleLineBlock = (kind: "bullet" | "ordered" | "task" | "quote") => {
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(toggleLineBlock(value, start, end, kind));
  };

  const handleApplyLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const { start, end } = selectionRef.current;
    setShowLinkMenu(false);
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(insertMarkdownLink(value, start, end, linkUrlInput));
    setLinkUrlInput("https://");
  };

  const handleDivider = () => {
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(insertDivider(value, start, end));
  };

  const handleClearFormatting = () => {
    const { start, end } = selectionRef.current;
    if (viewMode === "preview") setViewMode("split");
    applyEditResult(clearFormattingInSelection(value, start, end));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    selectionRef.current = { start, end };

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        handleInlineToggle("**", "**", "bold text");
        return;
      }
      if (key === "i") {
        e.preventDefault();
        handleInlineToggle("*", "*", "italic text");
        return;
      }
      if (key === "u") {
        e.preventDefault();
        handleInlineToggle("<u>", "</u>", "underlined text");
        return;
      }
      if (key === "h") {
        e.preventDefault();
        handleHighlightApply(activeHighlightColor);
        return;
      }
      if (key === "k") {
        e.preventDefault();
        setShowLinkMenu(true);
        return;
      }
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const indent = "  ";
      const nextText = value.slice(0, start) + indent + value.slice(end);
      applyEditResult({
        nextText,
        nextSelectionStart: start + indent.length,
        nextSelectionEnd: start + indent.length,
      });
    }
  };

  const activeSwatchColor =
    HIGHLIGHT_COLORS.find((c) => c.id === activeHighlightColor)?.swatch || "#fef08a";

  return (
    <div className={styles.editorWrapper}>
      {/* Sticky Rich Markdown Formatting Toolbar */}
      <div className={styles.toolbar} role="toolbar" aria-label="Markdown formatting toolbar">
        <div className={styles.toolbarLeft}>
          {/* Block Style / Heading Selector */}
          <div className={styles.toolbarGroup}>
            <select
              aria-label="Text heading level"
              title="Change selected line between Normal text and Headings"
              className={styles.selectControl}
              value={activeFormats.heading}
              onChange={handleHeadingChange}
            >
              <option value={0}>Normal Text</option>
              <option value={1}>Heading 1 (H1)</option>
              <option value={2}>Heading 2 (H2)</option>
              <option value={3}>Heading 3 (H3)</option>
            </select>
          </div>

          {/* Font Size Selector */}
          <div className={styles.toolbarGroup}>
            <select
              aria-label="Font size"
              title="Change selected text font size"
              className={styles.selectControl}
              value={activeFormats.fontSize}
              onChange={handleFontSizeChange}
            >
              {FONT_SIZE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <span className={styles.divider} aria-hidden="true" />

          {/* Inline Styling: Bold, Italic, Underline, Strike, Highlight, Inline Code */}
          <div className={styles.toolbarGroup}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInlineToggle("**", "**", "bold text")}
              className={`${styles.toolBtn} ${activeFormats.bold ? styles.toolBtnActive : ""}`}
              title="Bold (Ctrl+B)"
              aria-label="Bold"
            >
              <strong style={{ fontWeight: 800 }}>B</strong>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInlineToggle("*", "*", "italic text")}
              className={`${styles.toolBtn} ${activeFormats.italic ? styles.toolBtnActive : ""}`}
              title="Italic (Ctrl+I)"
              aria-label="Italic"
            >
              <em style={{ fontFamily: "Georgia, serif", fontSize: "0.92rem" }}>I</em>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInlineToggle("<u>", "</u>", "underlined text")}
              className={`${styles.toolBtn} ${activeFormats.underline ? styles.toolBtnActive : ""}`}
              title="Underline (Ctrl+U)"
              aria-label="Underline"
            >
              <span style={{ textDecoration: "underline", textUnderlineOffset: "2px" }}>U</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInlineToggle("~~", "~~", "strikethrough")}
              className={`${styles.toolBtn} ${activeFormats.strike ? styles.toolBtnActive : ""}`}
              title="Strikethrough"
              aria-label="Strikethrough"
            >
              <span style={{ textDecoration: "line-through" }}>S</span>
            </button>

            {/* Highlight button + color palette dropdown */}
            <div
              ref={highlightMenuRef}
              className={`${styles.highlightSplitWrap} ${
                activeFormats.highlight !== "none" ? styles.highlightSplitWrapActive : ""
              }`}
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleHighlightApply(activeHighlightColor)}
                className={styles.toolBtn}
                title="Highlight selected text (Ctrl+H)"
                aria-label="Highlight text"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m9 11-6 6v3h9l3-3" />
                  <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
                </svg>
                <span
                  className={styles.highlightSwatchDot}
                  style={{ backgroundColor: activeSwatchColor }}
                />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowLinkMenu(false);
                  setShowHighlightMenu((prev) => !prev);
                }}
                className={styles.toolBtn}
                style={{ minWidth: "18px", padding: "0 0.2rem" }}
                title="Choose highlight color"
                aria-label="Highlight color options"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {showHighlightMenu && (
                <div className={styles.popoverMenu}>
                  <span className={styles.popoverTitle}>Highlight Color</span>
                  {HIGHLIGHT_COLORS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleHighlightApply(item.id)}
                      className={styles.swatchRow}
                    >
                      <span
                        className={styles.swatchCircle}
                        style={{ backgroundColor: item.swatch }}
                      />
                      <span>{item.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleHighlightApply("none")}
                    className={styles.swatchRow}
                    style={{ color: "#ef4444", borderTop: "1px solid #f1f5f9", marginTop: "2px", paddingTop: "6px" }}
                  >
                    <span className={styles.swatchCircle} style={{ backgroundColor: "#ffffff" }} />
                    <span>Remove Highlight</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInlineToggle("`", "`", "code")}
              className={`${styles.toolBtn} ${activeFormats.code ? styles.toolBtnActive : ""}`}
              title="Inline Code"
              aria-label="Inline code"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
            </button>
          </div>

          <span className={styles.divider} aria-hidden="true" />

          {/* Block Lists, Quote, Link, Divider */}
          <div className={styles.toolbarGroup}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleLineBlock("bullet")}
              className={`${styles.toolBtn} ${
                activeFormats.listType === "bullet" ? styles.toolBtnActive : ""
              }`}
              title="Bullet List"
              aria-label="Bullet list"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <circle cx="4" cy="6" r="1" fill="currentColor" />
                <circle cx="4" cy="12" r="1" fill="currentColor" />
                <circle cx="4" cy="18" r="1" fill="currentColor" />
              </svg>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleLineBlock("ordered")}
              className={`${styles.toolBtn} ${
                activeFormats.listType === "ordered" ? styles.toolBtnActive : ""
              }`}
              title="Numbered List"
              aria-label="Numbered list"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <line x1="10" y1="6" x2="21" y2="6" />
                <line x1="10" y1="12" x2="21" y2="12" />
                <line x1="10" y1="18" x2="21" y2="18" />
                <path d="M4 6h1v4" />
                <path d="M4 10h2" />
                <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
              </svg>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleLineBlock("task")}
              className={`${styles.toolBtn} ${
                activeFormats.listType === "task" ? styles.toolBtnActive : ""
              }`}
              title="Checklist"
              aria-label="Checklist"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="6" height="6" rx="1" />
                <path d="m3 17 2 2 4-4" />
                <path d="M13 6h8" />
                <path d="M13 12h8" />
                <path d="M13 18h8" />
              </svg>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleLineBlock("quote")}
              className={`${styles.toolBtn} ${
                activeFormats.listType === "quote" ? styles.toolBtnActive : ""
              }`}
              title="Callout / Quote"
              aria-label="Blockquote"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
                <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
              </svg>
            </button>

            {/* Link Popover Button */}
            <div ref={linkMenuRef} style={{ position: "relative", display: "inline-flex" }}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowHighlightMenu(false);
                  setShowLinkMenu((prev) => !prev);
                }}
                className={styles.toolBtn}
                title="Insert Link (Ctrl+K)"
                aria-label="Insert link"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </button>

              {showLinkMenu && (
                <div className={styles.linkPopover}>
                  <span className={styles.popoverTitle}>Insert Link URL</span>
                  <input
                    type="url"
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    placeholder="https://example.com"
                    className={styles.linkInput}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleApplyLink();
                      }
                    }}
                    autoFocus
                  />
                  <div className={styles.linkActions}>
                    <button
                      type="button"
                      onClick={() => setShowLinkMenu(false)}
                      className={styles.linkCancelBtn}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyLink()}
                      className={styles.linkApplyBtn}
                    >
                      Insert Link
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleDivider}
              className={styles.toolBtn}
              title="Insert Horizontal Divider"
              aria-label="Horizontal divider"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="12" x2="21" y2="12" />
              </svg>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearFormatting}
              className={styles.toolBtn}
              title="Clear formatting from selected text or line"
              aria-label="Clear formatting"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
                <path d="M22 21H7" />
                <path d="m5 11 9 9" />
              </svg>
            </button>
          </div>
        </div>

        {/* View Mode Switcher: Write / Split / Preview */}
        <div className={styles.modeTabs} role="tablist" aria-label="Editor view mode">
          {(["write", "split", "preview"] as EditorViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={viewMode === mode}
              onClick={() => setViewMode(mode)}
              className={`${styles.modeTab} ${viewMode === mode ? styles.modeTabActive : ""}`}
            >
              {mode === "write" ? "Write" : mode === "split" ? "Split" : "Preview"}
            </button>
          ))}
        </div>
      </div>

      {/* Text Field Below Toolbar (+ Live Preview) */}
      <div
        className={`${styles.editorBody} ${
          viewMode === "split" ? styles.editorBodySplit : ""
        }`}
      >
        {viewMode !== "preview" && (
          <div className={styles.textareaPane}>
            <textarea
              ref={textareaRef}
              id={id}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                syncSelection();
              }}
              onSelect={syncSelection}
              onKeyUp={syncSelection}
              onMouseUp={syncSelection}
              onClick={syncSelection}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className={styles.textarea}
              style={{ minHeight: `${minHeight}px` }}
            />
          </div>
        )}

        {viewMode !== "write" && (
          <div
            className={`${styles.previewPane} ${
              viewMode === "preview" ? styles.previewPaneFull : ""
            }`}
            style={{ minHeight: `${minHeight}px` }}
          >
            <div className={styles.previewHeaderLabel}>Live Preview</div>
            {value.trim() ? (
              <MarkdownNotificationBody content={value} />
            ) : (
              <div className={styles.previewEmpty}>
                Formatted notification preview will appear here as you write...
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Hints & Counts */}
      <div className={styles.editorStatusBar}>
        <div className={styles.syntaxHints}>
          {selectedCharCount > 0 ? (
            <span className={styles.selectionStatus}>
              {selectedCharCount} characters selected — use the toolbar above to style
            </span>
          ) : (
            <>
              <span className={styles.syntaxChip}>
                <code># Heading</code>
              </span>
              <span className={styles.syntaxChip}>
                <code>**bold**</code>
              </span>
              <span className={styles.syntaxChip}>
                <code>==highlight==</code>
              </span>
              <span className={styles.syntaxChip}>
                <code>- list</code>
              </span>
            </>
          )}
        </div>

        <span>
          {wordCount} {wordCount === 1 ? "word" : "words"} &middot; {value.length} chars
        </span>
      </div>
    </div>
  );
}
