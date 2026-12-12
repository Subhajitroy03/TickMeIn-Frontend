import { encodeCode128B, encodeQrCode } from "./codes";
import type { CodeFormat, MailTemplateVariable } from "./types";

export const EMAIL_MAX_HTML_LENGTH = 200_000;
export const EMAIL_PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export type EmailLayoutStyle = "CARD" | "CLEAN";
export type EmailLayoutDensity = "COMPACT" | "COMFORTABLE" | "RELAXED";

export interface EmailLayoutConfig {
  widthPx: 560 | 600 | 680 | 720;
  layoutStyle: EmailLayoutStyle;
  density: EmailLayoutDensity;
  fontFamily: string;
  baseFontSizePx: number;
}

export const DEFAULT_EMAIL_LAYOUT: EmailLayoutConfig = {
  widthPx: 600,
  layoutStyle: "CARD",
  density: "COMFORTABLE",
  fontFamily: "Arial, Helvetica, sans-serif",
  baseFontSizePx: 15,
};

export const EMAIL_WIDTH_OPTIONS: { value: EmailLayoutConfig["widthPx"]; label: string }[] = [
  { value: 560, label: "560px (Narrow)" },
  { value: 600, label: "600px (Standard)" },
  { value: 680, label: "680px (Wide)" },
  { value: 720, label: "720px (Expanded)" },
];

export const EMAIL_FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "Arial / Sans", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia / Serif", value: "Georgia, 'Times New Roman', serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", value: "Tahoma, Geneva, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', Helvetica, sans-serif" },
  { label: "Courier / Mono", value: "'Courier New', Courier, monospace" },
];

export const EMAIL_FONT_SIZES: string[] = [
  "12px",
  "14px",
  "15px",
  "16px",
  "18px",
  "20px",
  "24px",
  "28px",
  "32px",
];

export const EMAIL_TEXT_COLORS: { label: string; value: string }[] = [
  { label: "Dark Ink", value: "#111827" },
  { label: "Slate", value: "#374151" },
  { label: "Muted", value: "#6b7280" },
  { label: "Emerald", value: "#15803d" },
  { label: "Teal", value: "#0f766e" },
  { label: "Blue", value: "#1d4ed8" },
  { label: "Purple", value: "#7e22ce" },
  { label: "Crimson", value: "#be123c" },
  { label: "Amber", value: "#b45309" },
  { label: "White", value: "#ffffff" },
];

export const EMAIL_HIGHLIGHT_COLORS: { label: string; value: string }[] = [
  { label: "Soft Yellow", value: "#fef08a" },
  { label: "Mint", value: "#dcfce7" },
  { label: "Sky", value: "#dbeafe" },
  { label: "Rose", value: "#fce7f3" },
  { label: "Peach", value: "#ffedd5" },
  { label: "Light Gray", value: "#f3f4f6" },
  { label: "Dark Slate", value: "#1e293b" },
];

export const STANDARD_TEMPLATE_KEYS: readonly string[] = [
  "name",
  "user_name",
  "email",
  "order_id",
  "scan_id",
  "event_name",
  "event_date",
  "company",
  "code_image",
];

export const DEFAULT_COMPOSER_INNER_HTML = `<p>Hi <span data-template-var="user_name">{{user_name}}</span>,</p><p>Your registration for <strong><span data-template-var="event_name">{{event_name}}</span></strong> is confirmed.</p><p><strong>Order ID:</strong> <span data-template-var="order_id">{{order_id}}</span></p><p>Present this pass at check-in:</p><p><span data-template-var="code_image">{{code_image}}</span></p>`;

// Must match backend sanitizeEmailHtml allowedTags and allowedAttributes
const ALLOWED_EMAIL_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "center",
  "code",
  "col",
  "colgroup",
  "div",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
]);

const VOID_EMAIL_TAGS = new Set(["br", "col", "hr", "img"]);

const GLOBAL_ALLOWED_ATTRS = new Set([
  "style",
  "align",
  "valign",
  "class",
  "dir",
  "lang",
  "title",
]);

const TAG_ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "name", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "border"]),
  table: new Set(["border", "cellpadding", "cellspacing", "width", "bgcolor"]),
  td: new Set(["colspan", "rowspan", "width", "height", "bgcolor"]),
  th: new Set(["colspan", "rowspan", "width", "height", "bgcolor"]),
};

const SAFE_CSS_PROPERTIES = new Set([
  "background",
  "background-color",
  "border",
  "border-bottom",
  "border-color",
  "border-left",
  "border-radius",
  "border-right",
  "border-style",
  "border-top",
  "border-width",
  "color",
  "display",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "height",
  "line-height",
  "list-style-type",
  "margin",
  "margin-bottom",
  "margin-left",
  "margin-right",
  "margin-top",
  "max-width",
  "padding",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "padding-top",
  "text-align",
  "text-decoration",
  "vertical-align",
  "width",
]);

const DENSITY_PADDING_PX: Record<EmailLayoutDensity, number> = {
  COMPACT: 20,
  COMFORTABLE: 28,
  RELAXED: 36,
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeBasicAttr(value: string): string {
  return value
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

/**
 * Validates URLs for email links (http, https, mailto) and rejects protocol-relative or script schemes.
 */
export function isSafeEmailUrl(rawUrl: string, allowCid = false): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  // Strip embedded ASCII control chars before checking scheme
  // eslint-disable-next-line no-control-regex
  const cleaned = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, "");
  if (cleaned.startsWith("//") || cleaned.startsWith("/\\")) return false;
  const colonIdx = cleaned.indexOf(":");
  if (colonIdx === -1) return false;
  const scheme = cleaned.slice(0, colonIdx).toLowerCase();
  if (scheme === "http" || scheme === "https" || scheme === "mailto") return true;
  if (allowCid && scheme === "cid") return true;
  return false;
}

function sanitizeInlineStyle(styleValue: string): string {
  const safeParts: string[] = [];
  for (const decl of styleValue.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!prop || !val || !SAFE_CSS_PROPERTIES.has(prop)) continue;
    const lowerVal = val.toLowerCase();
    if (
      lowerVal.includes("expression(") ||
      lowerVal.includes("javascript:") ||
      lowerVal.includes("vbscript:") ||
      lowerVal.includes("url(") ||
      lowerVal.includes("-moz-binding")
    ) {
      continue;
    }
    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join("; ");
}

function parseTagAttributes(attrText: string): { name: string; value: string }[] {
  const attrs: { name: string; value: string }[] = [];
  const attrRe = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrText)) !== null) {
    const name = match[1].toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? "";
    attrs.push({ name, value: unescapeBasicAttr(rawVal) });
  }
  return attrs;
}

/**
 * Normalizes TipTap <mark> highlight tags into backend-compatible <span style="background-color: ...">
 * and removes disallowed tags, attributes, event handlers, and unsafe URLs.
 */
export function sanitizeEmailHtmlForBackend(rawHtml: string): string {
  // Remove high-risk elements along with their inner content first
  let html = rawHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|svg|form|noscript)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|svg|form|input|textarea|select|button|link|meta|base)\b[^>]*\/?>/gi, "");

  // Normalize TipTap/pasted <mark> tags to <span style="background-color: ..."> because backend preserves <span> styles
  html = html.replace(/<\/?mark\b([^>]*)>/gi, (full, attrText: string) => {
    if (full.startsWith("</")) return "</span>";
    const attrs = parseTagAttributes(attrText);
    const dataColor = attrs.find((a) => a.name === "data-color")?.value;
    const existingStyle = attrs.find((a) => a.name === "style")?.value ?? "";
    const mergedStyle = existingStyle.toLowerCase().includes("background-color")
      ? sanitizeInlineStyle(existingStyle)
      : sanitizeInlineStyle(
          `${existingStyle ? `${existingStyle}; ` : ""}background-color: ${dataColor || "#fef08a"}`
        );
    return mergedStyle ? `<span style="${escapeHtml(mergedStyle)}">` : "<span>";
  });

  // Filter every remaining tag and attribute against backend sanitizeEmailHtml policy
  return html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag: string, attrText: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_EMAIL_TAGS.has(tag)) return "";
    if (full.startsWith("</")) {
      return VOID_EMAIL_TAGS.has(tag) ? "" : `</${tag}>`;
    }

    const attrs = parseTagAttributes(attrText);
    const allowedForTag = TAG_ALLOWED_ATTRS[tag];
    const cleanAttrs: string[] = [];

    for (const { name, value } of attrs) {
      if (name.startsWith("on") || name.startsWith("data-")) continue;
      if (!GLOBAL_ALLOWED_ATTRS.has(name) && !allowedForTag?.has(name)) continue;

      if (name === "href") {
        if (!isSafeEmailUrl(value, false)) continue;
        cleanAttrs.push(`href="${escapeHtml(value.trim())}"`);
        continue;
      }
      if (name === "src") {
        if (!isSafeEmailUrl(value, true)) continue;
        cleanAttrs.push(`src="${escapeHtml(value.trim())}"`);
        continue;
      }
      if (name === "style") {
        const cleanStyle = sanitizeInlineStyle(value);
        if (cleanStyle) cleanAttrs.push(`style="${escapeHtml(cleanStyle)}"`);
        continue;
      }
      if (name === "target") {
        const safeTarget = value === "_blank" ? "_blank" : "_self";
        cleanAttrs.push(`target="${safeTarget}"`);
        continue;
      }
      cleanAttrs.push(`${name}="${escapeHtml(value)}"`);
    }

    if (tag === "a" && cleanAttrs.some((a) => a.startsWith('target="_blank"'))) {
      if (!cleanAttrs.some((a) => a.startsWith("rel="))) {
        cleanAttrs.push('rel="noopener noreferrer"');
      }
    }

    const selfClose = VOID_EMAIL_TAGS.has(tag) ? " /" : "";
    return cleanAttrs.length > 0 ? `<${tag} ${cleanAttrs.join(" ")}${selfClose}>` : `<${tag}${selfClose}>`;
  });
}

/**
 * Detects unsupported HTML, scripts, event handlers, and unsafe URLs before preview/save/send.
 */
export function validateEmailTemplateSecurity(
  subject: string,
  htmlBody: string,
  textBody?: string
): string[] {
  const errors: string[] = [];
  if (htmlBody.length > EMAIL_MAX_HTML_LENGTH) {
    errors.push(`HTML template exceeds the ${EMAIL_MAX_HTML_LENGTH.toLocaleString()} character limit.`);
  }

  const combined = `${subject}\n${htmlBody}\n${textBody ?? ""}`;
  if (/<\s*(script|iframe|object|embed|svg|form|meta|base|link)\b/i.test(combined)) {
    errors.push("Unsupported HTML elements (<script>, <iframe>, <svg>, <form>, etc.) are not allowed.");
  }
  if (/<[a-zA-Z0-9-]+\b[^>]*\bon[a-z]{2,}\s*=/i.test(combined)) {
    errors.push("Inline JavaScript event handlers (onclick, onload, etc.) are not allowed.");
  }
  if (/(?:href|src)\s*=\s*["']?\s*(?:javascript|vbscript|data)\s*:/i.test(combined)) {
    errors.push("Unsafe URL protocols (javascript:, vbscript:, data:) are not allowed.");
  }
  if (/(?:href|src)\s*=\s*["']\s*\/\//i.test(combined)) {
    errors.push("Protocol-relative URLs (//...) are not allowed in email links or images.");
  }

  const tagRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  const unsupportedTags = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(htmlBody)) !== null) {
    const tag = m[1].toLowerCase();
    if (!ALLOWED_EMAIL_TAGS.has(tag) && tag !== "mark") {
      unsupportedTags.add(`<${tag}>`);
    }
    if (!m[0].startsWith("</")) {
      const attrs = parseTagAttributes(m[2] ?? "");
      for (const attr of attrs) {
        if (attr.name === "href" && attr.value.trim() && !isSafeEmailUrl(attr.value, false)) {
          errors.push(`Link URL "${attr.value}" must use http://, https://, or mailto:.`);
        }
        if (attr.name === "src" && attr.value.trim() && !isSafeEmailUrl(attr.value, true)) {
          errors.push(`Image source "${attr.value}" uses an unsupported protocol.`);
        }
      }
    }
  }
  if (unsupportedTags.size > 0) {
    errors.push(`Unsupported HTML tag(s): ${[...unsupportedTags].join(", ")}.`);
  }

  return errors;
}

export function extractTemplatePlaceholders(input: string): string[] {
  const keys = new Set<string>();
  for (const match of input.matchAll(EMAIL_PLACEHOLDER_RE)) {
    if (match[1]) keys.add(match[1]);
  }
  return [...keys];
}

export function hasMalformedPlaceholderBraces(input: string): boolean {
  // Replace every well-formed placeholder first, then see if stray {{ or }} remain
  const stripped = input.replace(EMAIL_PLACEHOLDER_RE, "");
  return stripped.includes("{{") || stripped.includes("}}");
}

export function validateTemplatePlaceholdersClient(
  allowedKeys: ReadonlySet<string>,
  template: { subject: string; htmlBody: string; textBody?: string }
): { ok: boolean; errors: string[]; usedVariables: string[] } {
  const errors: string[] = [];

  if (
    hasMalformedPlaceholderBraces(template.subject) ||
    hasMalformedPlaceholderBraces(template.htmlBody) ||
    (template.textBody ? hasMalformedPlaceholderBraces(template.textBody) : false)
  ) {
    errors.push(
      "Malformed placeholder braces detected. Variables must use exact {{variable_name}} syntax."
    );
  }

  const subjectVars = extractTemplatePlaceholders(template.subject);
  if (subjectVars.includes("code_image")) {
    errors.push("{{code_image}} cannot be used inside the email subject.");
  }

  const used = new Set<string>([
    ...subjectVars,
    ...extractTemplatePlaceholders(template.htmlBody),
    ...(template.textBody ? extractTemplatePlaceholders(template.textBody) : []),
  ]);

  const unknown = [...used].filter((k) => !allowedKeys.has(k));
  if (unknown.length > 0) {
    errors.push(
      `Unsupported template variable(s): ${unknown.map((k) => `{{${k}}}`).join(", ")}.`
    );
  }

  return { ok: errors.length === 0, errors, usedVariables: [...used] };
}

function mergeDefaultTagStyle(attrs: string, defaultStyle: string): string {
  const existingMatch = attrs.match(/\bstyle\s*=\s*"([^"]*)"/i);
  if (!existingMatch) {
    return `${attrs} style="${defaultStyle}"`;
  }
  const existing = existingMatch[1].trim();
  const extraProps = defaultStyle
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((decl) => {
      const prop = decl.split(":")[0]?.trim().toLowerCase();
      return prop ? !new RegExp(`(?:^|;)\\s*${prop}\\s*:`, "i").test(existing) : false;
    });
  if (extraProps.length === 0) return attrs;
  const combined = `${existing}${existing.endsWith(";") || existing === "" ? "" : ";"} ${extraProps.join("; ")}`.trim();
  return attrs.replace(existingMatch[0], `style="${combined}"`);
}

function applyEmailClientTypographyDefaults(
  innerHtml: string,
  layout: EmailLayoutConfig
): string {
  const pMargin =
    layout.density === "COMPACT"
      ? "0 0 8px 0"
      : layout.density === "RELAXED"
      ? "0 0 16px 0"
      : "0 0 12px 0";

  return innerHtml
    .replace(/<p([^>]*)>/gi, (_m, attrs: string) => `<p${mergeDefaultTagStyle(attrs, `margin: ${pMargin}; line-height: 1.6;`)}>`)
    .replace(/<h1([^>]*)>/gi, (_m, attrs: string) => `<h1${mergeDefaultTagStyle(attrs, "margin: 0 0 14px 0; font-size: 24px; line-height: 1.25; font-weight: 700; color: #0f172a;")}>`)
    .replace(/<h2([^>]*)>/gi, (_m, attrs: string) => `<h2${mergeDefaultTagStyle(attrs, "margin: 0 0 12px 0; font-size: 20px; line-height: 1.3; font-weight: 700; color: #0f172a;")}>`)
    .replace(/<h3([^>]*)>/gi, (_m, attrs: string) => `<h3${mergeDefaultTagStyle(attrs, "margin: 0 0 10px 0; font-size: 17px; line-height: 1.35; font-weight: 600; color: #0f172a;")}>`)
    .replace(/<ul([^>]*)>/gi, (_m, attrs: string) => `<ul${mergeDefaultTagStyle(attrs, `margin: ${pMargin}; padding-left: 22px;`)}>`)
    .replace(/<ol([^>]*)>/gi, (_m, attrs: string) => `<ol${mergeDefaultTagStyle(attrs, `margin: ${pMargin}; padding-left: 22px;`)}>`)
    .replace(/<li([^>]*)>/gi, (_m, attrs: string) => `<li${mergeDefaultTagStyle(attrs, "margin: 0 0 4px 0; line-height: 1.55;")}>`)
    .replace(/<blockquote([^>]*)>/gi, (_m, attrs: string) => `<blockquote${mergeDefaultTagStyle(attrs, "margin: 12px 0; padding: 8px 14px; border-left: 3px solid #22c55e; color: #374151;")}>`)
    .replace(/<a([^>]*)>/gi, (_m, attrs: string) => `<a${mergeDefaultTagStyle(attrs, "color: #15803d; text-decoration: underline;")}>`);
}

function isEditorHtmlEffectivelyEmpty(editorHtml: string): boolean {
  const withoutTags = editorHtml
    .replace(/<span[^>]*data-template-var="([a-zA-Z0-9_]+)"[^>]*>[\s\S]*?<\/span>/gi, "{{$1}}")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return withoutTags.length === 0;
}

/**
 * Serializes TipTap editor HTML into clean, responsive, inline-styled email HTML
 * preserving exact `{{variable_name}}` syntax and backend sanitizeEmailHtml compatibility.
 */
export function editorHtmlToTemplateHtml(
  editorHtml: string,
  layout: EmailLayoutConfig = DEFAULT_EMAIL_LAYOUT
): string {
  if (isEditorHtmlEffectivelyEmpty(editorHtml)) return "";

  // Convert atomic TipTap variable nodes back to exact {{variable_name}} tokens
  const withPlaceholders = editorHtml.replace(
    /<span[^>]*data-template-var="([a-zA-Z0-9_]+)"[^>]*>[\s\S]*?<\/span>/gi,
    "{{$1}}"
  );

  // Strip empty formatting-only wrapper artifacts cleanly and enforce backend tag/attr rules
  const sanitizedInner = sanitizeEmailHtmlForBackend(withPlaceholders).trim();
  if (!sanitizedInner) return "";

  const styledInner = applyEmailClientTypographyDefaults(sanitizedInner, layout);
  const pad = DENSITY_PADDING_PX[layout.density] ?? 28;
  const outerBg = layout.layoutStyle === "CARD" ? "#f4f6f8" : "#ffffff";
  const cardBorder = layout.layoutStyle === "CARD" ? "border: 1px solid #e5e7eb; border-radius: 12px;" : "";
  const layoutClass = `tmi-email-body tmi-style-${layout.layoutStyle.toLowerCase()} tmi-density-${layout.density.toLowerCase()} tmi-w-${layout.widthPx}`;

  return [
    `<table class="tmi-email-outer" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${outerBg}" style="width: 100%; background-color: ${outerBg}; margin: 0; padding: ${layout.layoutStyle === "CARD" ? "24px 12px" : "8px 0"};">`,
    `<tbody><tr><td align="center" style="padding: 0;">`,
    `<div class="${layoutClass}" style="max-width: ${layout.widthPx}px; width: 100%; margin: 0 auto; background-color: #ffffff; ${cardBorder} padding: ${pad}px; font-family: ${layout.fontFamily}; font-size: ${layout.baseFontSizePx}px; line-height: 1.6; color: #111827; text-align: left;">`,
    styledInner,
    `</div>`,
    `</td></tr></tbody></table>`,
  ].join("");
}

/**
 * Unwraps an existing email template container generated by this composer back into
 * layout settings + inner HTML for editing without nesting containers on save.
 */
export function unwrapEmailLayoutHtml(rawHtml: string): {
  innerHtml: string;
  layout: EmailLayoutConfig;
} {
  const layout: EmailLayoutConfig = { ...DEFAULT_EMAIL_LAYOUT };
  if (!/\btmi-email-outer\b/.test(rawHtml)) {
    return { innerHtml: rawHtml, layout };
  }

  const bodyDivMatch = rawHtml.match(
    /<div\b([^>]*\btmi-email-body\b[^>]*)>([\s\S]*)<\/div>\s*<\/td>\s*<\/tr>\s*<\/tbody>\s*<\/table>\s*$/i
  );
  if (!bodyDivMatch) {
    return { innerHtml: rawHtml, layout };
  }

  const divAttrs = parseTagAttributes(bodyDivMatch[1] ?? "");
  const classAttr = divAttrs.find((a) => a.name === "class")?.value ?? "";
  const styleAttr = divAttrs.find((a) => a.name === "style")?.value ?? "";
  const innerHtml = bodyDivMatch[2] ?? "";

  if (classAttr.includes("tmi-style-clean")) layout.layoutStyle = "CLEAN";
  else if (classAttr.includes("tmi-style-card")) layout.layoutStyle = "CARD";

  if (classAttr.includes("tmi-density-compact")) layout.density = "COMPACT";
  else if (classAttr.includes("tmi-density-relaxed")) layout.density = "RELAXED";
  else layout.density = "COMFORTABLE";

  if (classAttr.includes("tmi-w-560")) layout.widthPx = 560;
  else if (classAttr.includes("tmi-w-680")) layout.widthPx = 680;
  else if (classAttr.includes("tmi-w-720")) layout.widthPx = 720;
  else layout.widthPx = 600;

  const ffMatch = styleAttr.match(/font-family:\s*([^;]+)/i);
  if (ffMatch?.[1]) {
    const candidate = ffMatch[1].trim();
    if (EMAIL_FONT_FAMILIES.some((f) => f.value === candidate)) {
      layout.fontFamily = candidate;
    }
  }
  const fsMatch = styleAttr.match(/font-size:\s*(\d+)px/i);
  if (fsMatch?.[1]) {
    const parsedSize = Number(fsMatch[1]);
    if (parsedSize >= 12 && parsedSize <= 24) layout.baseFontSizePx = parsedSize;
  }

  return { innerHtml, layout };
}

/**
 * Converts saved template HTML (`{{variable}}` placeholders) into TipTap HTML
 * containing non-editable inline variable tokens (`<span data-template-var="...">`).
 */
export function templateHtmlToEditorHtml(rawHtml: string): {
  editorHtml: string;
  layout: EmailLayoutConfig;
} {
  const { innerHtml, layout } = unwrapEmailLayoutHtml(rawHtml);

  // Replace placeholders only inside text segments (never inside opening HTML tags)
  const parts = innerHtml.split(/(<[^>]+>)/g);
  const converted = parts
    .map((part) => {
      if (part.startsWith("<") && part.endsWith(">")) return part;
      return part.replace(EMAIL_PLACEHOLDER_RE, (_m, key: string) => {
        return `<span data-template-var="${escapeHtml(key)}">{{${escapeHtml(key)}}}</span>`;
      });
    })
    .join("");

  return { editorHtml: converted, layout };
}

export interface ClientPreviewAttendee {
  name?: string;
  email?: string | null;
  orderId?: string;
  scanId?: string | null;
  company?: string | null;
  customValues?: Record<string, unknown>;
}

export function buildSampleVariableMap(
  variables: MailTemplateVariable[],
  options: {
    eventName?: string;
    eventDate?: string;
    attendee?: ClientPreviewAttendee | null;
  } = {}
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const v of variables) {
    if (v.key !== "code_image") {
      map[v.key] = v.sampleValue;
    }
  }
  if (options.eventName) map.event_name = options.eventName;
  if (options.eventDate) map.event_date = options.eventDate;

  if (options.attendee) {
    const a = options.attendee;
    if (a.customValues) {
      for (const [key, val] of Object.entries(a.customValues)) {
        if (val === null || val === undefined) continue;
        if (Array.isArray(val)) map[key] = val.join(", ");
        else if (typeof val === "boolean") map[key] = val ? "Yes" : "No";
        else map[key] = String(val);
      }
    }
    if (a.name) {
      map.name = a.name;
      map.user_name = a.name;
    }
    if (a.email) map.email = a.email;
    if (a.orderId) map.order_id = a.orderId;
    if (a.scanId) map.scan_id = a.scanId;
    if (a.company) map.company = a.company;
  }

  return map;
}

function buildLocalPreviewCodeImgHtml(scanId: string, codeFormat: CodeFormat): string {
  const safeScanId = scanId || "ABCD2345EF";
  try {
    const svg =
      codeFormat === "QR"
        ? encodeQrCode(safeScanId).svg
        : encodeCode128B(safeScanId, { height: 56, quietZone: 8, verticalQuietZone: 4 }).svg;
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return `<img src="${dataUri}" alt="Check-in Code (${escapeHtml(safeScanId)})" style="display: block; max-width: ${codeFormat === "QR" ? "180px" : "240px"}; height: auto; border: 0; border-radius: 6px;" />`;
  } catch {
    return `<div style="display: inline-block; border: 1px dashed #94a3b8; padding: 10px 14px; font-family: monospace; font-size: 13px; color: #0f172a; background: #f8fafc;">[Check-in ${codeFormat}: ${escapeHtml(safeScanId)}]</div>`;
  }
}

export function htmlToPlainTextClient(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Renders a sanitized live preview using sample attendee data, escaping all substituted values
 * matching the backend renderPersonalizedEmail contract and verifying unresolved placeholders.
 */
export function renderClientEmailPreview(
  template: { subject: string; htmlBody: string; textBody?: string },
  variables: MailTemplateVariable[],
  options: {
    codeFormat?: CodeFormat;
    eventName?: string;
    eventDate?: string;
    attendee?: ClientPreviewAttendee | null;
  } = {}
): {
  subject: string;
  html: string;
  text: string;
  unresolvedPlaceholders: string[];
  hasCodePlaceholder: boolean;
} {
  const vars = buildSampleVariableMap(variables, {
    eventName: options.eventName,
    eventDate: options.eventDate,
    attendee: options.attendee,
  });

  const scanId = options.attendee?.scanId || vars.scan_id || "ABCD2345EF";
  const orderId = options.attendee?.orderId || vars.order_id || "EVT-000125";
  const format = options.codeFormat ?? "BARCODE";
  const inlineCodeHtml = buildLocalPreviewCodeImgHtml(scanId, format);
  const sanitizedHtml = sanitizeEmailHtmlForBackend(template.htmlBody);

  const unresolved = new Set<string>();
  const resolveValue = (key: string): string => {
    if (key in vars) return vars[key];
    unresolved.add(key);
    return `{{${key}}}`;
  };

  const renderedSubject = template.subject
    .replace(EMAIL_PLACEHOLDER_RE, (_m, key: string) =>
      key === "code_image" ? "" : resolveValue(key)
    )
    .replace(/[\r\n]+/g, " ")
    .trim();

  const hasCodePlaceholder = extractTemplatePlaceholders(sanitizedHtml).includes("code_image");

  const renderedHtml = sanitizedHtml.replace(EMAIL_PLACEHOLDER_RE, (_m, key: string) => {
    if (key === "code_image") return inlineCodeHtml;
    return escapeHtml(resolveValue(key));
  });

  const baseText = template.textBody?.trim()
    ? template.textBody
    : htmlToPlainTextClient(sanitizedHtml);
  const renderedText = baseText.replace(EMAIL_PLACEHOLDER_RE, (_m, key: string) => {
    if (key === "code_image") return `[Check-in Code attached: ${orderId}-code.png]`;
    return resolveValue(key);
  });

  return {
    subject: renderedSubject,
    html: renderedHtml,
    text: renderedText,
    unresolvedPlaceholders: [...unresolved],
    hasCodePlaceholder,
  };
}
