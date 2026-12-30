"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import {
  DEFAULT_EMAIL_LAYOUT,
  EMAIL_FONT_FAMILIES,
  EMAIL_FONT_SIZES,
  EMAIL_HIGHLIGHT_COLORS,
  EMAIL_TEXT_COLORS,
  EMAIL_WIDTH_OPTIONS,
  editorHtmlToTemplateHtml,
  isSafeEmailUrl,
  renderClientEmailPreview,
  templateHtmlToEditorHtml,
  validateEmailTemplateSecurity,
  validateTemplatePlaceholdersClient,
  type EmailLayoutConfig,
  type EmailLayoutDensity,
  type EmailLayoutStyle,
} from "@/lib/mailTemplate";
import type { CodeFormat, EventAttendee, MailTemplateVariable } from "@/lib/types";
import { TemplateVariableExtension } from "./TemplateVariableExtension";

export interface EmailRichTextEditorProps {
  value: string;
  onChange: (nextHtmlBody: string) => void;
  variables: MailTemplateVariable[];
  codeFormat: CodeFormat;
  subject: string;
  textBody: string;
  eventName?: string;
  eventDate?: string;
  sampleAttendees?: EventAttendee[];
  resetSignal?: number;
  onRequestServerPreview?: () => void;
  serverPreviewLoading?: boolean;
}

type EditorMode = "edit" | "preview";
type PreviewViewport = "desktop" | "mobile";
type PreviewTab = "html" | "text" | "source";

function buildPreviewFrameDoc(bodyHtml: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; color: #111827; font-family: Arial, Helvetica, sans-serif; }
  img { max-width: 100%; height: auto; }
  a { color: #15803d; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

type PopoverPosition = {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
};

function ToolbarPopover({
  open,
  anchorRef,
  containerRef,
  popoverRef,
  width,
  align = "left",
  className = "",
  children,
}: {
  open: boolean;
  anchorRef: RefObject<HTMLButtonElement | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  popoverRef: RefObject<HTMLDivElement | null>;
  width: number;
  align?: "left" | "right";
  className?: string;
  children: ReactNode;
}) {
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const updatePos = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const effectiveWidth = Math.min(width, Math.max(0, vw - margin * 2));

    const bounds = containerRef.current?.getBoundingClientRect();
    const minLeft = Math.max(margin, bounds ? bounds.left + margin : margin);
    const maxRight = Math.min(vw - margin, bounds ? bounds.right - margin : vw - margin);

    let left = align === "right" ? rect.right - effectiveWidth : rect.left;
    if (left + effectiveWidth > maxRight) {
      left = rect.right - effectiveWidth;
    }
    if (left + effectiveWidth > maxRight) {
      left = maxRight - effectiveWidth;
    }
    if (left < minLeft) {
      left = minLeft;
    }
    left = Math.max(margin, Math.min(left, vw - effectiveWidth - margin));

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;

    if (openAbove) {
      setPos({
        left,
        bottom: vh - rect.top + 6,
        width: effectiveWidth,
        maxHeight: Math.max(120, Math.min(340, spaceAbove)),
      });
    } else {
      setPos({
        left,
        top: rect.bottom + 6,
        width: effectiveWidth,
        maxHeight: Math.max(120, Math.min(340, spaceBelow)),
      });
    }
  }, [anchorRef, containerRef, width, align]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePos();
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open, updatePos]);

  if (!open || !pos || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popoverRef}
      style={{
        position: "fixed",
        left: pos.left,
        top: pos.top,
        bottom: pos.bottom,
        width: pos.width,
        maxHeight: pos.maxHeight,
      }}
      className={`z-[70] overflow-y-auto rounded-xl border border-white/15 bg-[#0f1912] shadow-2xl ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}

function EditorToolbar({
  editor,
  variables,
}: {
  editor: Editor;
  variables: MailTemplateVariable[];
}) {
  const [textColorOpen, setTextColorOpen] = useState(false);
  const [bgColorOpen, setBgColorOpen] = useState(false);
  const [varMenuOpen, setVarMenuOpen] = useState(false);
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const textColorBtnRef = useRef<HTMLButtonElement>(null);
  const bgColorBtnRef = useRef<HTMLButtonElement>(null);
  const varMenuBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const textAttrs = ed.getAttributes("textStyle") as {
        color?: string;
        backgroundColor?: string;
        fontFamily?: string;
        fontSize?: string;
      };
      const linkAttrs = ed.getAttributes("link") as { href?: string };
      let blockType = "paragraph";
      if (ed.isActive("heading", { level: 1 })) blockType = "h1";
      else if (ed.isActive("heading", { level: 2 })) blockType = "h2";
      else if (ed.isActive("heading", { level: 3 })) blockType = "h3";

      let align: "left" | "center" | "right" | "justify" = "left";
      if (ed.isActive({ textAlign: "center" })) align = "center";
      else if (ed.isActive({ textAlign: "right" })) align = "right";
      else if (ed.isActive({ textAlign: "justify" })) align = "justify";

      return {
        blockType,
        align,
        isBold: ed.isActive("bold"),
        isItalic: ed.isActive("italic"),
        isUnderline: ed.isActive("underline"),
        isStrike: ed.isActive("strike"),
        isBulletList: ed.isActive("bulletList"),
        isOrderedList: ed.isActive("orderedList"),
        isLink: ed.isActive("link"),
        linkHref: linkAttrs.href ?? "",
        color: textAttrs.color ?? "",
        backgroundColor: textAttrs.backgroundColor ?? "",
        fontFamily: textAttrs.fontFamily ?? "",
        fontSize: textAttrs.fontSize ?? "",
        canUndo: ed.can().chain().undo().run(),
        canRedo: ed.can().chain().redo().run(),
      };
    },
  });

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        toolbarRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setTextColorOpen(false);
      setBgColorOpen(false);
      setVarMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTextColorOpen(false);
        setBgColorOpen(false);
        setVarMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const standardVars = useMemo(
    () => variables.filter((v) => v.source === "standard" && v.key !== "code_image"),
    [variables]
  );
  const customVars = useMemo(
    () => variables.filter((v) => v.source === "custom"),
    [variables]
  );
  const codeImageVar = useMemo(
    () => variables.find((v) => v.key === "code_image"),
    [variables]
  );

  const insertVariable = (key: string) => {
    editor
      .chain()
      .focus()
      .insertContent({ type: "templateVariable", attrs: { variableKey: key } })
      .run();
    setVarMenuOpen(false);
  };

  const applyBlockStyle = (next: string) => {
    const chain = editor.chain().focus();
    if (next === "paragraph") {
      chain.setParagraph().run();
      return;
    }
    const level = Number(next.replace("h", "")) as 1 | 2 | 3;
    chain.toggleHeading({ level }).run();
  };

  const openLinkEditor = () => {
    setLinkError(null);
    setLinkUrl(state.linkHref || "https://");
    setTextColorOpen(false);
    setBgColorOpen(false);
    setVarMenuOpen(false);
    setLinkBarOpen((v) => !v);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkBarOpen(false);
      setLinkError(null);
      return;
    }
    if (!isSafeEmailUrl(trimmed, false)) {
      setLinkError("URL must start with https://, http://, or mailto:.");
      return;
    }
    editor.chain().focus().setLink({ href: trimmed }).run();
    setLinkBarOpen(false);
    setLinkError(null);
  };

  const toolBtn = (active = false) =>
    `rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? "border-[#9ef587]/55 bg-[#9ef587]/15 text-[#9ef587]"
        : "border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
    } disabled:opacity-40 disabled:cursor-not-allowed`;

  return (
    <div
      ref={toolbarRef}
      className="space-y-2 border-b border-white/[0.08] bg-black/35 p-2.5"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Undo / Redo */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={toolBtn()}
            disabled={!state.canUndo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().undo().run()}
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            type="button"
            className={toolBtn()}
            disabled={!state.canRedo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().redo().run()}
            title="Redo (Ctrl+Y)"
          >
            Redo
          </button>
        </div>

        <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

        {/* Paragraph / Headings */}
        <select
          aria-label="Text block style"
          value={state.blockType}
          onChange={(e) => applyBlockStyle(e.target.value)}
          className="rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1.5 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
        >
          <option value="paragraph">Paragraph</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>

        {/* Font Family */}
        <select
          aria-label="Font family"
          value={state.fontFamily}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) editor.chain().focus().unsetFontFamily().run();
            else editor.chain().focus().setFontFamily(val).run();
          }}
          className="max-w-[140px] rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1.5 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
        >
          <option value="">Default Font</option>
          {EMAIL_FONT_FAMILIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Font Size */}
        <select
          aria-label="Font size"
          value={state.fontSize}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) {
              const chain = editor.chain().focus();
              const maybeUnset = (chain as unknown as { unsetFontSize?: () => typeof chain })
                .unsetFontSize;
              if (typeof maybeUnset === "function") {
                maybeUnset.call(chain).run();
              } else {
                chain.setFontSize("").run();
              }
            } else {
              editor.chain().focus().setFontSize(val).run();
            }
          }}
          className="rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1.5 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
        >
          <option value="">Size</option>
          {EMAIL_FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}
            </option>
          ))}
        </select>

        <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

        {/* Inline Marks */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`${toolBtn(state.isBold)} font-bold min-w-[30px]`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold (Ctrl+B)"
            aria-pressed={state.isBold}
          >
            B
          </button>
          <button
            type="button"
            className={`${toolBtn(state.isItalic)} italic min-w-[30px]`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
            aria-pressed={state.isItalic}
          >
            I
          </button>
          <button
            type="button"
            className={`${toolBtn(state.isUnderline)} underline min-w-[30px]`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline (Ctrl+U)"
            aria-pressed={state.isUnderline}
          >
            U
          </button>
          <button
            type="button"
            className={`${toolBtn(state.isStrike)} line-through min-w-[30px]`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
            aria-pressed={state.isStrike}
          >
            S
          </button>
        </div>

        {/* Text Color Picker */}
        <div>
          <button
            ref={textColorBtnRef}
            type="button"
            className={`${toolBtn(Boolean(state.color))} inline-flex items-center gap-1.5`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setTextColorOpen((v) => !v);
              setBgColorOpen(false);
              setVarMenuOpen(false);
            }}
            title="Text Color"
            aria-expanded={textColorOpen}
          >
            <span>Color</span>
            <span
              className="h-2.5 w-2.5 rounded-sm border border-white/25"
              style={{ backgroundColor: state.color || "#111827" }}
            />
          </button>
          <ToolbarPopover
            open={textColorOpen}
            anchorRef={textColorBtnRef}
            containerRef={toolbarRef}
            popoverRef={popoverRef}
            width={224}
            className="p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Text Color</span>
              <button
                type="button"
                className="text-zinc-300 hover:text-white underline"
                onClick={() => {
                  editor.chain().focus().unsetColor().run();
                  setTextColorOpen(false);
                }}
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {EMAIL_TEXT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    editor.chain().focus().setColor(c.value).run();
                    setTextColorOpen(false);
                  }}
                  className={`h-6 w-full rounded border transition-transform hover:scale-105 ${
                    state.color.toLowerCase() === c.value.toLowerCase()
                      ? "border-[#9ef587] ring-1 ring-[#9ef587]"
                      : "border-white/20"
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
            <label className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px] text-zinc-300">
              <span>Custom color</span>
              <input
                type="color"
                aria-label="Custom text color"
                value={state.color || "#111827"}
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                className="h-6 w-10 cursor-pointer rounded border border-white/15 bg-transparent p-0"
              />
            </label>
          </ToolbarPopover>
        </div>

        {/* Background / Highlight Color Picker */}
        <div>
          <button
            ref={bgColorBtnRef}
            type="button"
            className={`${toolBtn(Boolean(state.backgroundColor))} inline-flex items-center gap-1.5`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setBgColorOpen((v) => !v);
              setTextColorOpen(false);
              setVarMenuOpen(false);
            }}
            title="Highlight / Background Color"
            aria-expanded={bgColorOpen}
          >
            <span>Highlight</span>
            <span
              className="h-2.5 w-2.5 rounded-sm border border-white/25"
              style={{ backgroundColor: state.backgroundColor || "transparent" }}
            />
          </button>
          <ToolbarPopover
            open={bgColorOpen}
            anchorRef={bgColorBtnRef}
            containerRef={toolbarRef}
            popoverRef={popoverRef}
            width={224}
            className="p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Highlight Color</span>
              <button
                type="button"
                className="text-zinc-300 hover:text-white underline"
                onClick={() => {
                  editor.chain().focus().unsetBackgroundColor().run();
                  setBgColorOpen(false);
                }}
              >
                Clear
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {EMAIL_HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    editor.chain().focus().setBackgroundColor(c.value).run();
                    setBgColorOpen(false);
                  }}
                  className={`h-6 w-full rounded border transition-transform hover:scale-105 ${
                    state.backgroundColor.toLowerCase() === c.value.toLowerCase()
                      ? "border-[#9ef587] ring-1 ring-[#9ef587]"
                      : "border-white/20"
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
            <label className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px] text-zinc-300">
              <span>Custom fill</span>
              <input
                type="color"
                aria-label="Custom highlight color"
                value={state.backgroundColor || "#fef08a"}
                onChange={(e) =>
                  editor.chain().focus().setBackgroundColor(e.target.value).run()
                }
                className="h-6 w-10 cursor-pointer rounded border border-white/15 bg-transparent p-0"
              />
            </label>
          </ToolbarPopover>
        </div>

        <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

        {/* Text Alignment */}
        <div className="flex items-center gap-1" role="group" aria-label="Text alignment">
          {(["left", "center", "right", "justify"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              className={toolBtn(state.align === dir)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().setTextAlign(dir).run()}
              title={`Align ${dir}`}
            >
              {dir.charAt(0).toUpperCase() + dir.slice(1)}
            </button>
          ))}
        </div>

        <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

        {/* Lists */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={toolBtn(state.isBulletList)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bulleted list"
          >
            Bullets
          </button>
          <button
            type="button"
            className={toolBtn(state.isOrderedList)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Numbered list"
          >
            Numbered
          </button>
        </div>

        {/* Link + Clear Formatting */}
        <button
          type="button"
          className={toolBtn(state.isLink || linkBarOpen)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={openLinkEditor}
          title="Insert or edit hyperlink"
        >
          Link
        </button>

        <button
          type="button"
          className={toolBtn()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          title="Clear formatting from selection"
        >
          Clear Format
        </button>

        {/* Dynamic Variable Insertion Menu */}
        <div className="ml-auto">
          <button
            ref={varMenuBtnRef}
            type="button"
            className="rounded-lg border border-[#9ef587]/45 bg-[#9ef587]/12 px-2.5 py-1.5 text-xs font-semibold text-[#9ef587] hover:bg-[#9ef587]/20 transition-colors"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setVarMenuOpen((v) => !v);
              setTextColorOpen(false);
              setBgColorOpen(false);
            }}
            aria-expanded={varMenuOpen}
          >
            + Insert Variable
          </button>

          <ToolbarPopover
            open={varMenuOpen}
            anchorRef={varMenuBtnRef}
            containerRef={toolbarRef}
            popoverRef={popoverRef}
            width={288}
            align="right"
            className="p-2 space-y-2"
          >
            {codeImageVar && (
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Pass Code Attachment
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertVariable(codeImageVar.key)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#9ef587]/30 bg-[#9ef587]/10 px-2.5 py-1.5 text-left text-xs text-[#b5f9a3] hover:bg-[#9ef587]/20"
                >
                  <span className="font-medium truncate">{codeImageVar.label}</span>
                  <code className="shrink-0 font-mono text-[11px]">{codeImageVar.token}</code>
                </button>
              </div>
            )}

            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Attendee &amp; Event Fields
              </div>
              <div className="space-y-0.5">
                {standardVars.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertVariable(v.key)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.07]"
                    title={`Sample: ${v.sampleValue}`}
                  >
                    <span className="truncate">{v.label}</span>
                    <code className="shrink-0 font-mono text-[11px] text-[#9ef587]">
                      {v.token}
                    </code>
                  </button>
                ))}
              </div>
            </div>

            {customVars.length > 0 && (
              <div className="border-t border-white/10 pt-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Custom Event Fields
                </div>
                <div className="space-y-0.5">
                  {customVars.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertVariable(v.key)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.07]"
                      title={`Sample: ${v.sampleValue}`}
                    >
                      <span className="truncate">{v.label}</span>
                      <code className="shrink-0 font-mono text-[11px] text-[#9ef587]">
                        {v.token}
                      </code>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </ToolbarPopover>
        </div>
      </div>

      {/* Inline Link Editor Bar */}
      {linkBarOpen && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/40 p-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://example.com or mailto:support@example.com"
            className="input !py-1.5 text-xs flex-1 min-w-[200px]"
            aria-label="Link URL"
          />
          <button
            type="button"
            onClick={applyLink}
            className="btn btn-primary py-1.5 px-3 text-xs"
          >
            Apply Link
          </button>
          {state.isLink && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setLinkBarOpen(false);
                setLinkError(null);
              }}
              className="btn py-1.5 px-3 text-xs text-rose-200 border-rose-500/30"
            >
              Unlink
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setLinkBarOpen(false);
              setLinkError(null);
            }}
            className="btn py-1.5 px-2.5 text-xs text-zinc-400"
          >
            Cancel
          </button>
          {linkError && <div className="w-full text-[11px] text-rose-300">{linkError}</div>}
        </div>
      )}
    </div>
  );
}

export default function EmailRichTextEditor({
  value,
  onChange,
  variables,
  codeFormat,
  subject,
  textBody,
  eventName,
  eventDate,
  sampleAttendees = [],
  resetSignal = 0,
  onRequestServerPreview,
  serverPreviewLoading = false,
}: EmailRichTextEditorProps) {
  const [initialParsed] = useState(() => templateHtmlToEditorHtml(value));
  const [layout, setLayout] = useState<EmailLayoutConfig>(initialParsed.layout);
  const [mode, setMode] = useState<EditorMode>("edit");
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>("desktop");
  const [previewTab, setPreviewTab] = useState<PreviewTab>("html");
  const [selectedSampleId, setSelectedSampleId] = useState<string>("__builtin__");

  const layoutRef = useRef<EmailLayoutConfig>(layout);
  layoutRef.current = layout;
  const lastSerializedRef = useRef<string>(value);
  const lastResetSignalRef = useRef<number>(resetSignal);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        undoRedo: { depth: 100 },
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          defaultProtocol: "https",
          protocols: ["http", "https", "mailto"],
          isAllowedUri: (url, ctx) => ctx.defaultValidate(url) && isSafeEmailUrl(url, false),
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
          },
        },
      }),
      TextStyleKit,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      TemplateVariableExtension,
    ],
    content: initialParsed.editorHtml,
    editorProps: {
      attributes: {
        class: "tmi-email-prose",
        "aria-label": "Email HTML body editor",
      },
    },
    onUpdate: ({ editor: ed }) => {
      const nextSerialized = editorHtmlToTemplateHtml(ed.getHTML(), layoutRef.current);
      lastSerializedRef.current = nextSerialized;
      onChange(nextSerialized);
    },
  });

  // Re-sync when parent resets template (e.g. Starter Template, Clear Body, or Event change)
  useEffect(() => {
    if (!editor) return;
    const isExplicitReset = resetSignal !== lastResetSignalRef.current;
    if (!isExplicitReset && value === lastSerializedRef.current) return;

    lastResetSignalRef.current = resetSignal;
    const parsed = templateHtmlToEditorHtml(value);
    setLayout(parsed.layout);
    layoutRef.current = parsed.layout;
    editor.commands.setContent(parsed.editorHtml, { emitUpdate: false });
    const normalized = editorHtmlToTemplateHtml(editor.getHTML(), parsed.layout);
    lastSerializedRef.current = normalized;
    if (normalized !== value) {
      onChange(normalized);
    }
  }, [editor, value, resetSignal, onChange]);

  useEffect(() => {
    if (!editor) return;
    const transaction = editor.state.tr;
    editor.state.doc.descendants((node, pos) => {
      if (
        node.type.name === "templateVariable" &&
        node.attrs.variableKey === "code_image" &&
        node.attrs.previewFormat !== codeFormat
      ) {
        transaction.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          previewFormat: codeFormat,
        });
      }
    });
    if (transaction.docChanged) {
      editor.view.dispatch(transaction.setMeta("addToHistory", false));
    }
  }, [editor, codeFormat, value, resetSignal]);

  const updateLayout = (patch: Partial<EmailLayoutConfig>) => {
    const nextLayout: EmailLayoutConfig = { ...layoutRef.current, ...patch };
    setLayout(nextLayout);
    layoutRef.current = nextLayout;
    if (editor) {
      const nextSerialized = editorHtmlToTemplateHtml(editor.getHTML(), nextLayout);
      lastSerializedRef.current = nextSerialized;
      onChange(nextSerialized);
    }
  };

  const allowedKeys = useMemo(() => {
    const keys = new Set<string>(variables.map((v) => v.key));
    if (keys.size === 0) {
      for (const k of [
        "name",
        "user_name",
        "email",
        "order_id",
        "scan_id",
        "event_name",
        "event_date",
        "company",
        "code_image",
      ]) {
        keys.add(k);
      }
    }
    return keys;
  }, [variables]);

  const securityErrors = useMemo(
    () => validateEmailTemplateSecurity(subject, value, textBody),
    [subject, value, textBody]
  );

  const placeholderValidation = useMemo(
    () => validateTemplatePlaceholdersClient(allowedKeys, { subject, htmlBody: value, textBody }),
    [allowedKeys, subject, value, textBody]
  );

  const chosenAttendee = useMemo(
    () => sampleAttendees.find((a) => a.id === selectedSampleId) ?? null,
    [sampleAttendees, selectedSampleId]
  );

  const livePreview = useMemo(() => {
    return renderClientEmailPreview(
      { subject, htmlBody: value, textBody },
      variables,
      {
        codeFormat,
        eventName,
        eventDate,
        attendee: chosenAttendee,
      }
    );
  }, [subject, value, textBody, variables, codeFormat, eventName, eventDate, chosenAttendee]);

  const allErrors = [...securityErrors, ...placeholderValidation.errors];
  const cardPadPx =
    layout.density === "COMPACT" ? 20 : layout.density === "RELAXED" ? 36 : 28;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a120d]">
      {/* Mode Switcher + Layout Config Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.025] px-3 py-2">
        <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-0.5">
          {(
            [
              { id: "edit", label: "Edit" },
              { id: "preview", label: "Live Preview" },
            ] as { id: EditorMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                mode === tab.id
                  ? "bg-[#9ef587] text-[#07130a]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mode === "edit" ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Width</span>
              <select
                aria-label="Email content width"
                value={layout.widthPx}
                onChange={(e) =>
                  updateLayout({
                    widthPx: Number(e.target.value) as EmailLayoutConfig["widthPx"],
                  })
                }
                className="rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
              >
                {EMAIL_WIDTH_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Layout</span>
              <select
                aria-label="Email layout style"
                value={layout.layoutStyle}
                onChange={(e) =>
                  updateLayout({ layoutStyle: e.target.value as EmailLayoutStyle })
                }
                className="rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
              >
                <option value="CARD">Email Card</option>
                <option value="CLEAN">Clean White</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Spacing</span>
              <select
                aria-label="Email padding density"
                value={layout.density}
                onChange={(e) =>
                  updateLayout({ density: e.target.value as EmailLayoutDensity })
                }
                className="rounded-lg border border-white/10 bg-[#0d1610] px-2 py-1 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
              >
                <option value="COMPACT">Compact</option>
                <option value="COMFORTABLE">Comfortable</option>
                <option value="RELAXED">Relaxed</option>
              </select>
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5">
              {(["desktop", "mobile"] as PreviewViewport[]).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setPreviewViewport(vp)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium ${
                    previewViewport === vp
                      ? "bg-white/15 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {vp === "desktop" ? "Desktop" : "Mobile (375px)"}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5">
              {(
                [
                  { id: "html", label: "HTML" },
                  { id: "text", label: "Plain Text" },
                  { id: "source", label: "Template Source" },
                ] as { id: PreviewTab; label: string }[]
              ).map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => setPreviewTab(pt.id)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium ${
                    previewTab === pt.id
                      ? "bg-[#9ef587] text-[#07130a] font-semibold"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {pt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Validation Status Banner (if errors exist) */}
      {allErrors.length > 0 && (
        <div className="border-b border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 space-y-1">
          {allErrors.map((err) => (
            <div key={err}>{err}</div>
          ))}
        </div>
      )}

      {/* EDIT MODE: Kept mounted when toggling to preserve content, cursor, and undo history */}
      <div className={mode === "edit" ? "block" : "hidden"}>
        {editor && <EditorToolbar editor={editor} variables={variables} />}

        {/* Quick-insert bar for common tokens */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] bg-black/20 px-3 py-2 text-[11px]">
          <span className="text-zinc-500">Quick tokens:</span>
          {[
            { key: "user_name", label: "Attendee Name" },
            { key: "event_name", label: "Event Name" },
            { key: "order_id", label: "Order ID" },
            { key: "scan_id", label: "Scan ID" },
            { key: "code_image", label: "Pass Code Image" },
          ].map((quick) => (
            <button
              key={quick.key}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor
                  ?.chain()
                  .focus()
                  .insertContent({ type: "templateVariable", attrs: { variableKey: quick.key } })
                  .run()
              }
              className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                quick.key === "code_image"
                  ? "border-[#9ef587]/40 bg-[#9ef587]/10 text-[#9ef587] hover:bg-[#9ef587]/20"
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:text-white"
              }`}
              title={`Inserts {{${quick.key}}}`}
            >
              + {quick.label}
            </button>
          ))}
        </div>

        {/* Simulated Email Paper Canvas */}
        <div
          className="overflow-x-auto bg-[#08110b] p-4 transition-colors sm:p-6"
          onClick={() => {
            if (editor && !editor.isFocused) editor.commands.focus();
          }}
        >
          <div
            className={`mx-auto w-full bg-[#0d1610] text-[#e6ede7] transition-all ${
              layout.layoutStyle === "CARD"
                ? "rounded-xl border border-white/10 shadow-xl"
                : ""
            }`}
            style={{
              maxWidth: `${layout.widthPx}px`,
              padding: `${cardPadPx}px`,
              fontFamily: layout.fontFamily,
              fontSize: `${layout.baseFontSizePx}px`,
            }}
          >
            {editor ? (
              <EditorContent editor={editor} />
            ) : (
              <div className="min-h-[280px] text-xs text-slate-400">Initializing editor...</div>
            )}
          </div>
        </div>
      </div>

      {/* LIVE PREVIEW MODE */}
      {mode === "preview" && (
        <div className="space-y-3 bg-black/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs">
            <div className="space-y-0.5 min-w-0">
              <div className="text-zinc-400">
                Subject:{" "}
                <strong className="text-white">{livePreview.subject || "(No subject)"}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {livePreview.unresolvedPlaceholders.length === 0 ? (
                  <span className="text-[#9ef587]">
                    All placeholders resolved cleanly with sample data
                  </span>
                ) : (
                  <span className="text-amber-300">
                    Unresolved placeholders:{" "}
                    {livePreview.unresolvedPlaceholders.map((k) => `{{${k}}}`).join(", ")}
                  </span>
                )}
                {livePreview.hasCodePlaceholder ? (
                  <span className="text-zinc-400">
                    · {codeFormat} check-in code rendered inline ({chosenAttendee?.scanId || "ABCD2345EF"})
                  </span>
                ) : (
                  <span className="text-amber-300/80">
                    · No &#123;&#123;code_image&#125;&#125; placeholder in body (pass still sent as attachment)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sampleAttendees.length > 0 && (
                <select
                  aria-label="Select sample attendee for preview"
                  value={selectedSampleId}
                  onChange={(e) => setSelectedSampleId(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0d1610] px-2.5 py-1 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
                >
                  <option value="__builtin__">Built-in Sample (Alex Doe)</option>
                  {sampleAttendees.slice(0, 20).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.orderId})
                    </option>
                  ))}
                </select>
              )}

              {onRequestServerPreview && (
                <button
                  type="button"
                  className="btn py-1 px-3 text-xs"
                  disabled={serverPreviewLoading || allErrors.length > 0}
                  onClick={onRequestServerPreview}
                >
                  {serverPreviewLoading ? "Verifying..." : "Verify Server Preview"}
                </button>
              )}
            </div>
          </div>

          {previewTab === "html" ? (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#141c17] p-3">
              <div
                className="mx-auto transition-all duration-200"
                style={{ width: previewViewport === "mobile" ? "375px" : "100%", maxWidth: "100%" }}
              >
                <iframe
                  srcDoc={buildPreviewFrameDoc(
                    livePreview.html || "<p style='padding:20px;color:#6b7280'>Empty email body</p>"
                  )}
                  sandbox=""
                  title="Live rendered email preview"
                  className="h-[400px] w-full rounded-lg border border-white/15 bg-white"
                />
              </div>
            </div>
          ) : previewTab === "text" ? (
            <pre className="max-h-96 overflow-auto rounded-xl border border-white/10 bg-black/45 p-4 font-mono text-xs text-zinc-200 whitespace-pre-wrap">
              {livePreview.text || "(Empty plain-text output)"}
            </pre>
          ) : (
            <pre className="max-h-96 overflow-auto rounded-xl border border-white/10 bg-black/45 p-4 font-mono text-xs text-zinc-200 whitespace-pre-wrap">
              {value || "(Empty HTML template)"}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
