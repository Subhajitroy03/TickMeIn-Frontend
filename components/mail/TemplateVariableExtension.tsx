"use client";

import type React from "react";
import { useMemo } from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { encodeCode128B, encodeQrCode } from "@/lib/codes";
import type { CodeFormat } from "@/lib/types";

const VARIABLE_LABELS: Record<string, string> = {
  user_name: "Attendee Name",
  name: "Name",
  email: "Email",
  order_id: "Order ID",
  scan_id: "Scan ID",
  event_name: "Event Name",
  event_date: "Event Date",
  company: "Company",
};

function getVariableLabel(variableKey: string): string {
  return (
    VARIABLE_LABELS[variableKey] ??
    variableKey.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export interface TemplateVariableOptions {
  HTMLAttributes: Record<string, string>;
}

const TemplateVariableView: React.FC<NodeViewProps> = ({ node, selected, deleteNode }) => {
  const variableKey = String(node.attrs.variableKey || "").trim();
  const isCodeImage = variableKey === "code_image";
  const variableLabel = getVariableLabel(variableKey);
  const codeFormat: CodeFormat = node.attrs.previewFormat === "QR" ? "QR" : "BARCODE";
  const previewSvg = useMemo(() => {
    if (!isCodeImage) return "";
    const sampleScanId = "ABCD2345EF";
    const svg =
      codeFormat === "QR"
        ? encodeQrCode(sampleScanId, 2).svg
        : encodeCode128B(sampleScanId, { height: 28, quietZone: 8, verticalQuietZone: 3 }).svg;
    return svg.replace("<svg ", '<svg width="100%" height="100%" ');
  }, [codeFormat, isCodeImage]);

  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      data-template-var={variableKey}
      title={
        isCodeImage
          ? `Sample ${codeFormat === "QR" ? "QR code" : "barcode"} preview; replaced with the recipient's pass code when sent`
          : `Dynamic value: ${variableLabel}`
      }
      className={`relative mx-0.5 inline-flex select-none cursor-default align-middle transition-all ${
        isCodeImage
          ? "flex-col items-center gap-1 rounded-lg border border-white/10 bg-[#111c15] px-2.5 py-2 text-zinc-100 shadow-lg"
          : "items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-[12px] font-medium leading-tight text-zinc-100"
      } ${selected ? "ring-2 ring-emerald-500 ring-offset-1" : ""}`}
    >
      {isCodeImage ? (
        <>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
            Sample {codeFormat === "QR" ? "QR code" : "barcode"}
          </span>
          <span
            aria-label={`Sample ${codeFormat === "QR" ? "QR code" : "barcode"} preview`}
            role="img"
            className={`block ${codeFormat === "QR" ? "h-16 w-16" : "h-8 w-32"}`}
            dangerouslySetInnerHTML={{ __html: previewSvg }}
          />
        </>
      ) : (
        <span>{variableLabel}</span>
      )}
      <button
        type="button"
        aria-label={`Remove ${variableKey} variable`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          deleteNode();
        }}
        className={`rounded text-[11px] leading-none ${
          isCodeImage
            ? "absolute right-0.5 top-0.5 px-1 text-zinc-500 hover:bg-white/10 hover:text-white"
            : "ml-0.5 px-0.5 opacity-60 hover:bg-black/10 hover:opacity-100"
        }`}
      >
        &times;
      </button>
    </NodeViewWrapper>
  );
};

export const TemplateVariableExtension = Node.create<TemplateVariableOptions>({
  name: "templateVariable",

  inline: true,
  group: "inline",
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      variableKey: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-template-var")?.trim() ?? "",
        renderHTML: (attributes) => {
          const key = String(attributes.variableKey || "").trim();
          return key ? { "data-template-var": key } : {};
        },
      },
      previewFormat: {
        default: "BARCODE",
        rendered: false,
        parseHTML: () => "BARCODE",
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-template-var]",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const key = element.getAttribute("data-template-var")?.trim();
          return key ? { variableKey: key } : false;
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const key = String(node.attrs.variableKey || "").trim();
    return [
      "span",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-template-var": key,
      }),
      `{{${key}}}`,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TemplateVariableView);
  },
});
