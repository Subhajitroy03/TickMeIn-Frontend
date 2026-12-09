"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, Table } from "@/components/ui";
import { downloadAttendeeImportTemplate } from "@/lib/export";
import { fmtTime } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import type { ImportConfirmResponse, ImportPreviewResponse } from "@/lib/types";
import * as api from "@/lib/api";

export default function ImportPage() {
  const { toast, refreshTotalAttendees, admin } = useApp();

  const canImport = hasPermission(admin, "attendees:import");
  const canViewAttendees = hasPermission(admin, "attendees:view");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  // Preview state from POST /admin/attendees/import/preview
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [previewTab, setPreviewTab] = useState<"valid" | "existing" | "invalid">("valid");

  // Confirm state from POST /admin/attendees/import/confirm
  const [confirming, setConfirming] = useState(false);
  const [confirmResult, setConfirmResult] = useState<ImportConfirmResponse | null>(null);

  const reset = () => {
    setPreview(null);
    setConfirmResult(null);
    setUploadError(null);
    setUploading(false);
    setConfirming(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileSelect = async (file?: File) => {
    if (!file) return;
    setUploadError(null);

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "xlsx") {
      setUploadError("Invalid file type. Only Excel (.xlsx) workbooks are supported.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError("File is too large. Maximum allowed file size is 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const data = await api.importAttendeesPreview(file);
      setPreview(data);
      if (data.validCount > 0) setPreviewTab("valid");
      else if (data.invalidCount > 0) setPreviewTab("invalid");
      else setPreviewTab("existing");
      toast(`Workbook analyzed: ${data.validCount} valid rows ready to import`, "success");
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      const msg = err instanceof Error ? err.message : "Failed to analyze workbook";
      setUploadError(msg);
      toast(msg, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setConfirming(true);
    setUploadError(null);
    try {
      const data = await api.importAttendeesConfirm(preview.importId);
      setConfirmResult(data);
      toast(`Successfully imported ${data.imported} attendees`, "success");
      if (canViewAttendees) {
        refreshTotalAttendees();
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      const msg = err instanceof Error ? err.message : "Failed to confirm attendee import";
      setUploadError(msg);
      toast(msg, "error");
    } finally {
      setConfirming(false);
    }
  };

  if (!canImport || forbiddenError) {
    return (
      <AccessDenied
        sectionName="Import Attendees"
        message={forbiddenError || undefined}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* ---------------------------------------------------- */}
      {/* CASE 1: CONFIRMED / IMPORT COMPLETED                 */}
      {/* ---------------------------------------------------- */}
      {confirmResult ? (
        <div className="card mx-auto max-w-2xl p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-[#9ef587] ring-1 ring-emerald-400/25">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-white">Import Completed</h2>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div>
              <span className="text-xs uppercase text-zinc-400">Imported</span>
              <p className="mt-1 text-2xl font-bold text-[#9ef587] tabular-nums">{confirmResult.imported}</p>
            </div>
            <div>
              <span className="text-xs uppercase text-zinc-400">Skipped (Duplicate)</span>
              <p className="mt-1 text-2xl font-bold text-zinc-200 tabular-nums">{confirmResult.skipped}</p>
            </div>
            <div>
              <span className="text-xs uppercase text-zinc-400">Failed</span>
              <p className="mt-1 text-2xl font-bold text-rose-400 tabular-nums">{confirmResult.failed}</p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button className="btn" onClick={reset}>
              Import Another Spreadsheet
            </button>
            {canViewAttendees && (
              <Link href="/attendees" className="btn btn-primary inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                View Attendees List
              </Link>
            )}
          </div>
        </div>
      ) : preview ? (
        /* ---------------------------------------------------- */
        /* CASE 2: IMPORT PREVIEW VALIDATED                     */
        /* ---------------------------------------------------- */
        <div className="space-y-6">
          <div className="card p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-6 w-6 text-[#9ef587]" />
                  <h2 className="text-lg font-bold text-white">{preview.fileName}</h2>
                  <span className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-xs text-zinc-400">
                    Expires {fmtTime(preview.expiresAt)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <button type="button" className="btn" onClick={reset} disabled={confirming}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary inline-flex items-center gap-2"
                  disabled={preview.validCount === 0 || confirming}
                  onClick={handleConfirmImport}
                >
                  {confirming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      Confirm & Import ({preview.validCount} rows)
                    </>
                  )}
                </button>
              </div>
            </div>

            {uploadError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Summary Metrics */}
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <span className="text-xs uppercase font-medium text-zinc-400">Total Rows</span>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">{preview.totalRows}</p>
              </div>

              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
                <span className="text-xs uppercase font-medium text-[#9ef587]">Valid (To Import)</span>
                <p className="mt-1 text-2xl font-bold text-[#9ef587] tabular-nums">{preview.validCount}</p>
              </div>

              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5">
                <span className="text-xs uppercase font-medium text-amber-300">Existing (Skipped)</span>
                <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">{preview.existingCount}</p>
              </div>

              <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5">
                <span className="text-xs uppercase font-medium text-rose-300">Invalid Rows</span>
                <p className="mt-1 text-2xl font-bold text-rose-300 tabular-nums">{preview.invalidCount}</p>
              </div>
            </div>
          </div>

          {/* Tabbed Preview Tables */}
          <div className="card overflow-hidden">
            <div className="flex border-b border-white/[0.08] bg-white/[0.02] px-4">
              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                  previewTab === "valid"
                    ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setPreviewTab("valid")}
              >
                <CheckCircle2 className="h-4 w-4 text-[#9ef587]" />
                Valid Rows ({preview.validCount})
              </button>

              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                  previewTab === "existing"
                    ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setPreviewTab("existing")}
              >
                <AlertTriangle className="h-4 w-4 text-amber-300" />
                Existing (Will be Skipped) ({preview.existingCount})
              </button>

              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                  previewTab === "invalid"
                    ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setPreviewTab("invalid")}
              >
                <XCircle className="h-4 w-4 text-rose-400" />
                Invalid Rows ({preview.invalidCount})
              </button>
            </div>

            <div className="p-4">
              {previewTab === "valid" && (
                <Table
                  key="valid"
                  rows={preview.validRows}
                  rowKey={(r) => `${r.orderId}-${r.rowNumber}`}
                  empty="No valid rows ready to import."
                  cols={[
                    {
                      header: "Row",
                      cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber ?? "—"}</span>,
                    },
                    {
                      header: "Order ID",
                      cell: (r) => <code className="font-mono text-xs font-semibold text-zinc-100">{r.orderId}</code>,
                    },
                    {
                      header: "Attendee Name",
                      cell: (r) => {
                        const combinedName =
                          r.name || [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";
                        return <span className="font-medium text-zinc-100">{combinedName}</span>;
                      },
                    },
                    { header: "Company", cell: (r) => r.company || "—" },
                    { header: "Contact No.", cell: (r) => r.contactNo || "—" },
                    { header: "Registration Type", cell: (r) => r.registrationType || "—" },
                    { header: "Email", cell: (r) => r.email || "—" },
                    {
                      header: "Meal",
                      cell: (r) => (r.mealPreference ? <Badge value={r.mealPreference} /> : "—"),
                    },
                  ]}
                />
              )}

              {previewTab === "existing" && (
                <Table
                  key="existing"
                  rows={preview.existingRows}
                  rowKey={(r) => `${r.orderId}-${r.rowNumber}`}
                  empty="No existing duplicates found."
                  cols={[
                    {
                      header: "Row",
                      cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber}</span>,
                    },
                    {
                      header: "Order ID (Already Registered)",
                      cell: (r) => <code className="font-mono text-xs text-amber-300 font-semibold">{r.orderId}</code>,
                    },
                    { header: "Attendee Name", cell: (r) => r.name || "—" },
                  ]}
                />
              )}

              {previewTab === "invalid" && (
                <Table
                  key="invalid"
                  rows={preview.invalidRows}
                  rowKey={(r) => `${r.rowNumber}-${r.orderId || "err"}`}
                  empty="No validation errors found in workbook."
                  cols={[
                    {
                      header: "Row",
                      cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber}</span>,
                    },
                    {
                      header: "Order ID",
                      cell: (r) => <code className="font-mono text-xs text-zinc-200">{r.orderId || "Missing"}</code>,
                    },
                    {
                      header: "Validation Errors",
                      cell: (r) => (
                        <div className="text-xs text-rose-300">
                          {Array.isArray(r.errors) ? r.errors.join(", ") : String(r.errors)}
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ---------------------------------------------------- */
        /* CASE 3: UPLOAD SCREEN                                */
        /* ---------------------------------------------------- */
        <div className="space-y-6">
          <div className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-white">Import Attendees via Excel</h2>
              <button
                type="button"
                className="btn inline-flex items-center gap-2"
                onClick={async () => {
                  await downloadAttendeeImportTemplate();
                  toast("Sample Excel template downloaded", "success");
                }}
              >
                <Download className="h-4 w-4 text-[#9ef587]" />
                Download Template (.xlsx)
              </button>
            </div>

            {uploadError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Drag & Drop Upload Zone */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                if (e.dataTransfer.files?.[0]) handleFileSelect(e.dataTransfer.files[0]);
              }}
              className={`mt-5 cursor-pointer rounded-2xl border-2 border-dashed p-12 text-center transition-colors ${
                drag ? "border-[#9ef587] bg-[#9ef587]/10" : "border-white/15 bg-black/25 hover:border-[#9ef587]/45 hover:bg-white/[0.03]"
              }`}
            >
              {uploading ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-10 w-10 animate-spin text-[#9ef587]" />
                  <p className="text-sm font-medium text-zinc-200">Validating spreadsheet...</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-[#9ef587] ring-1 ring-emerald-400/25">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-zinc-100">
                    Drop Excel (.xlsx) here or click to browse
                  </p>
                  <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400">
                    Max 5 MB · .xlsx
                  </span>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileSelect(e.target.files[0]);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
