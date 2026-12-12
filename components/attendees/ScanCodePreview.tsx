"use client";

import { useMemo, useState } from "react";
import { Barcode, Check, Copy, Download, QrCode } from "lucide-react";
import { downloadSvgFile, encodeCode128B, encodeQrCode } from "@/lib/codes";
import type { CodeFormat } from "@/lib/types";

export default function ScanCodePreview({
  scanId,
  attendeeName,
  format,
  defaultFormat = "BARCODE",
  compact = false,
}: {
  scanId: string;
  attendeeName?: string;
  format?: CodeFormat;
  defaultFormat?: CodeFormat;
  compact?: boolean;
}) {
  const activeFormat: CodeFormat = format ?? defaultFormat ?? "BARCODE";
  const [copied, setCopied] = useState(false);

  const normalizedScanId = scanId.trim();

  const rendered = useMemo(() => {
    if (!normalizedScanId) {
      return { svg: null, error: "Missing attendee Scan ID" };
    }
    try {
      if (activeFormat === "QR") {
        const qr = encodeQrCode(normalizedScanId, 4);
        return { svg: qr.svg, error: null };
      }
      const bar = encodeCode128B(normalizedScanId, {
        height: 56,
        quietZone: 10,
        verticalQuietZone: 4,
      });
      return { svg: bar.svg, error: null };
    } catch (err: unknown) {
      return {
        svg: null,
        error: err instanceof Error ? err.message : "Unable to encode Scan ID",
      };
    }
  }, [normalizedScanId, activeFormat]);

  const handleCopy = () => {
    if (!normalizedScanId) return;
    navigator.clipboard.writeText(normalizedScanId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Check-in Pass
          </span>
          <code className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-[#9ef587]">
            {scanId}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
            title="Copy Scan ID"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#9ef587]" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-xs font-medium text-zinc-200">
            {activeFormat === "QR" ? (
              <>
                <QrCode className="h-3.5 w-3.5 text-[#9ef587]" />
                QR Code
              </>
            ) : (
              <>
                <Barcode className="h-3.5 w-3.5 text-[#9ef587]" />
                Barcode
              </>
            )}
          </span>

          {rendered.svg && (
            <button
              type="button"
              className="btn !px-2.5 !py-1 text-xs"
              onClick={() =>
                downloadSvgFile(
                  rendered.svg!,
                  `${(attendeeName || scanId).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${scanId}-${activeFormat.toLowerCase()}.svg`
                )
              }
              title="Download SVG"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {rendered.error ? (
        <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {rendered.error}
        </div>
      ) : rendered.svg ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-white p-3.5 shadow-inner">
          <div
            className={
              activeFormat === "QR"
                ? compact
                  ? "h-32 w-32"
                  : "h-40 w-40"
                : compact
                ? "w-full max-w-xs"
                : "w-full max-w-sm"
            }
            dangerouslySetInnerHTML={{ __html: rendered.svg }}
          />
          <span className="mt-1.5 font-mono text-[11px] font-semibold tracking-[0.18em] text-zinc-900">
            {scanId}
          </span>
        </div>
      ) : null}
    </div>
  );
}
