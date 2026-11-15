"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
import { useApp } from "@/components/AppProvider";
import { Badge, Table } from "@/components/ui";
import { downloadAttendeeImportTemplate } from "@/lib/export";
import { fmtTime } from "@/lib/format";
import type { ImportConfirmResponse, ImportPreviewResponse } from "@/lib/types";
import * as api from "@/lib/api";

export default function ImportPage() {
  const router = useRouter();
  const { toast, refreshTotalAttendees, admin } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";

  useEffect(() => {
    if (isModerator) {
      router.replace("/");
    }
  }, [isModerator, router]);

  if (isModerator) {
    return null;
  }

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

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
      refreshTotalAttendees();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to confirm attendee import";
      setUploadError(msg);
      toast(msg, "error");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ---------------------------------------------------- */}
      {/* CASE 1: CONFIRMED / IMPORT COMPLETED                 */}
      {/* ---------------------------------------------------- */}
      {confirmResult ? (
        <div className="card mx-auto max-w-2xl p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900">Import Completed Successfully</h2>
            <p className="mt-1 text-sm text-slate-500">
              The attendee records have been created in the database and are now ready for check-in.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div>
              <span className="text-xs uppercase text-slate-400">Imported</span>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{confirmResult.imported}</p>
            </div>
            <div>
              <span className="text-xs uppercase text-slate-400">Skipped (Duplicate)</span>
              <p className="mt-1 text-2xl font-bold text-slate-700">{confirmResult.skipped}</p>
            </div>
            <div>
              <span className="text-xs uppercase text-slate-400">Failed</span>
              <p className="mt-1 text-2xl font-bold text-red-600">{confirmResult.failed}</p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button className="btn" onClick={reset}>
              Import Another Spreadsheet
            </button>
            <Link href="/attendees" className="btn btn-primary inline-flex items-center gap-1.5">
              <Users className="h-4 w-4" />
              View Attendees List
            </Link>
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
                  <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
                  <h2 className="text-lg font-bold text-slate-900">{preview.fileName}</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Preview generated. Review the parsed records below before confirming. Preview expires at{" "}
                  {fmtTime(preview.expiresAt)}.
                </p>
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
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Summary Metrics */}
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                <span className="text-xs uppercase font-medium text-slate-400">Total Rows</span>
                <p className="mt-1 text-2xl font-bold text-slate-900">{preview.totalRows}</p>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                <span className="text-xs uppercase font-medium text-emerald-700">Valid (To Import)</span>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{preview.validCount}</p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5">
                <span className="text-xs uppercase font-medium text-amber-700">Existing (Skipped)</span>
                <p className="mt-1 text-2xl font-bold text-amber-700">{preview.existingCount}</p>
              </div>

              <div className="rounded-lg border border-red-200 bg-red-50/50 p-3.5">
                <span className="text-xs uppercase font-medium text-red-700">Invalid Rows</span>
                <p className="mt-1 text-2xl font-bold text-red-700">{preview.invalidCount}</p>
              </div>
            </div>
          </div>

          {/* Tabbed Preview Tables */}
          <div className="card overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50/50 px-4">
              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 ${
                  previewTab === "valid"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setPreviewTab("valid")}
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Valid Rows ({preview.validCount})
              </button>

              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 ${
                  previewTab === "existing"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setPreviewTab("existing")}
              >
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Existing (Will be Skipped) ({preview.existingCount})
              </button>

              <button
                className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 ${
                  previewTab === "invalid"
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setPreviewTab("invalid")}
              >
                <XCircle className="h-4 w-4 text-red-600" />
                Invalid Rows ({preview.invalidCount})
              </button>
            </div>

            <div className="p-4">
              {previewTab === "valid" && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    These rows passed validation and will be inserted upon confirmation.
                  </p>
                  <Table
                    rows={preview.validRows}
                    rowKey={(r) => `${r.orderId}-${r.rowNumber}`}
                    empty="No valid rows ready to import."
                    cols={[
                      {
                        header: "Row",
                        cell: (r) => <span className="text-xs text-slate-400">#{r.rowNumber ?? "—"}</span>,
                      },
                      {
                        header: "Order ID",
                        cell: (r) => <code className="font-mono text-xs font-semibold">{r.orderId}</code>,
                      },
                      {
                        header: "Attendee Name",
                        cell: (r) => {
                          const combinedName =
                            r.name || [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";
                          return <span className="font-medium text-slate-900">{combinedName}</span>;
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
                </div>
              )}

              {previewTab === "existing" && (
                <div className="space-y-2">
                  <p className="text-xs text-amber-700">
                    These Order IDs already exist in the database and will be automatically skipped to prevent duplicates.
                  </p>
                  <Table
                    rows={preview.existingRows}
                    rowKey={(r) => `${r.orderId}-${r.rowNumber}`}
                    empty="No existing duplicates found."
                    cols={[
                      {
                        header: "Row",
                        cell: (r) => <span className="text-xs text-slate-400">#{r.rowNumber}</span>,
                      },
                      {
                        header: "Order ID (Already Registered)",
                        cell: (r) => <code className="font-mono text-xs text-amber-900 font-semibold">{r.orderId}</code>,
                      },
                      { header: "Attendee Name", cell: (r) => r.name || "—" },
                    ]}
                  />
                </div>
              )}

              {previewTab === "invalid" && (
                <div className="space-y-2">
                  <p className="text-xs text-red-700">
                    These rows contain errors and cannot be imported. Fix them in your spreadsheet before importing if needed.
                  </p>
                  <Table
                    rows={preview.invalidRows}
                    rowKey={(r) => `${r.rowNumber}-${r.orderId || "err"}`}
                    empty="No validation errors found in workbook."
                    cols={[
                      {
                        header: "Row",
                        cell: (r) => <span className="text-xs text-slate-400">#{r.rowNumber}</span>,
                      },
                      {
                        header: "Order ID",
                        cell: (r) => <code className="font-mono text-xs">{r.orderId || "Missing"}</code>,
                      },
                      {
                        header: "Validation Errors",
                        cell: (r) => (
                          <div className="text-xs text-red-700">
                            {Array.isArray(r.errors) ? r.errors.join(", ") : String(r.errors)}
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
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
            <h2 className="text-lg font-bold text-slate-900">Import Attendees via Excel</h2>
            <p className="mt-1 text-sm text-slate-500">
              Upload an Excel (.xlsx) file with your attendee list. The system validates all rows and shows a preview before inserting.
            </p>

            {uploadError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
              className={`mt-5 cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                drag ? "border-indigo-500 bg-indigo-50/60" : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
              }`}
            >
              {uploading ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                  <p className="text-sm font-medium text-slate-700">Uploading and validating spreadsheet...</p>
                  <p className="text-xs text-slate-400">Checking for duplicate Order IDs and format errors</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    Drag and drop your Excel workbook (.xlsx) here, or click to browse
                  </p>
                  <p className="text-xs text-slate-500">Maximum file size: 5 MB · Up to 5,000 rows</p>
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

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="btn inline-flex items-center gap-2"
                onClick={async () => {
                  await downloadAttendeeImportTemplate();
                  toast("Sample Excel template downloaded", "success");
                }}
              >
                <Download className="h-4 w-4" />
                Download Excel (.xlsx) Template
              </button>

              <span className="text-xs text-slate-400">Supported columns: Order ID, First Name, Last Name, Company, Contact No., Registration Type, Email Id, Meal Preference (Single "Name" column also supported)</span>
            </div>
          </div>

          {/* Format Guide */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-900">Spreadsheet Format Requirements</h3>
            <div className="mt-3 space-y-2 text-xs text-slate-600">
              <p>• <strong>Order ID:</strong> Required and must be unique. Used as the barcode for checking in.</p>
              <p>• <strong>First Name & Last Name:</strong> Required attendee name fields (or single <code>Name</code> column for backward compatibility). Automatically combined as <em>First Name + &quot; &quot; + Last Name</em>.</p>
              <p>• <strong>Optional Columns:</strong> Company, Contact No., Registration Type, Email Id, Meal Preference.</p>
              <p>• <strong>Meal Preference:</strong> Accepts <code>Veg</code> or <code>Non-Veg</code> (stored as <code>VEG</code> or <code>NON_VEG</code>).</p>
              <p>• <strong>Duplicates:</strong> Rows matching already-registered Order IDs will be detected and skipped without failing the rest of the import.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
