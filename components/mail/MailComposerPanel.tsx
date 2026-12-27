"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { BrandLoader, Modal } from "@/components/ui";
import EmailRichTextEditor from "@/components/mail/EmailRichTextEditor";
import * as api from "@/lib/api";
import { fmtTime } from "@/lib/format";
import {
  DEFAULT_COMPOSER_INNER_HTML,
  DEFAULT_EMAIL_LAYOUT,
  STANDARD_TEMPLATE_KEYS,
  editorHtmlToTemplateHtml,
  validateEmailTemplateSecurity,
  validateTemplatePlaceholdersClient,
} from "@/lib/mailTemplate";
import type {
  AttendeeFieldDefinition,
  CodeFormat,
  CreateMailCampaignInput,
  EventAttendee,
  MailAudienceSpec,
  MailAudienceSummary,
  MailCampaign,
  MailPreviewResponse,
  MailQuotaStatus,
  MailReadinessResponse,
  MailTemplateVariable,
  UpdateMailCampaignInput,
} from "@/lib/types";

const DEFAULT_HTML_TEMPLATE = editorHtmlToTemplateHtml(
  DEFAULT_COMPOSER_INNER_HTML,
  DEFAULT_EMAIL_LAYOUT
);

function buildPreviewSrcDoc(bodyHtml: string): string {
  const hasWrapper = /\btmi-email-outer\b/.test(bodyHtml);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body { margin: 0; padding: ${hasWrapper ? "0" : "20px"}; font-family: Arial, Helvetica, sans-serif; color: #111827; background: #ffffff; font-size: 15px; line-height: 1.6; }
  img { max-width: 100%; height: auto; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

export default function MailComposerPanel({
  eventId,
  eventName,
  eventDate,
  defaultEmail,
  fallbackCodeFormat = "BARCODE",
  canViewAttendees,
  readiness,
  editingCampaign = null,
  onCampaignCreated,
  onCampaignUpdated,
  onCancelEdit,
  onQuotaChanged,
  toast,
}: {
  eventId: string;
  eventName?: string;
  eventDate?: string;
  defaultEmail?: string;
  fallbackCodeFormat?: CodeFormat;
  canViewAttendees: boolean;
  readiness: MailReadinessResponse | null;
  editingCampaign?: MailCampaign | null;
  onCampaignCreated: (campaign: MailCampaign, startImmediately: boolean) => void;
  onCampaignUpdated?: (campaign: MailCampaign, startImmediately: boolean) => void;
  onCancelEdit?: () => void;
  onQuotaChanged: (quota?: MailQuotaStatus) => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const isEditing = Boolean(editingCampaign);
  const [variables, setVariables] = useState<MailTemplateVariable[]>([]);
  const [varsLoading, setVarsLoading] = useState(true);
  const [activeFields, setActiveFields] = useState<AttendeeFieldDefinition[]>([]);

  // Composer form fields
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState(DEFAULT_HTML_TEMPLATE);
  const [textBody, setTextBody] = useState("");
  const [showTextBody, setShowTextBody] = useState(false);
  const [codeFormat, setCodeFormat] = useState<CodeFormat>(fallbackCodeFormat);

  // Audience state
  const [audienceMode, setAudienceMode] = useState<"KEEP" | "ALL" | "FILTER" | "SELECTED">("ALL");
  const [filterQ, setFilterQ] = useState("");
  const [fieldFilterDraft, setFieldFilterDraft] = useState<Record<string, string>>({});
  const [selectedAttendeeIds, setSelectedAttendeeIds] = useState<string[]>([]);

  // Attendee picker state (for SELECTED mode)
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerRows, setPickerRows] = useState<EventAttendee[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);

  // Modals & action states
  const [formError, setFormError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState<MailPreviewResponse | null>(null);
  const [previewMode, setPreviewMode] = useState<"html" | "text">("html");

  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmail, setTestEmail] = useState(defaultEmail || "");
  const [sendingTest, setSendingTest] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [confirmExclusion, setConfirmExclusion] = useState<{
    summary: MailAudienceSummary;
    startImmediately: boolean;
    saveAsDraft?: boolean;
  } | null>(null);
  const [editorResetSignal, setEditorResetSignal] = useState(0);

  const loadComposerMeta = useCallback(async () => {
    setVarsLoading(true);
    try {
      const [varRes, fieldsRes] = await Promise.all([
        api.listMailVariables(eventId),
        canViewAttendees
          ? api.listAttendeeFields(eventId, false).catch(() => [] as AttendeeFieldDefinition[])
          : Promise.resolve([] as AttendeeFieldDefinition[]),
      ]);
      setVariables(varRes.variables);
      if (!editingCampaign) {
        setCodeFormat(varRes.codeFormat || fallbackCodeFormat);
      }
      setActiveFields(fieldsRes);
    } catch {
      setVariables([]);
      if (!editingCampaign) {
        setCodeFormat(fallbackCodeFormat);
      }
    } finally {
      setVarsLoading(false);
    }
  }, [eventId, canViewAttendees, fallbackCodeFormat, editingCampaign]);

  useEffect(() => {
    if (editingCampaign) {
      setName(editingCampaign.name);
      setSubject(editingCampaign.subject);
      setHtmlBody(editingCampaign.htmlBody || DEFAULT_HTML_TEMPLATE);
      setEditorResetSignal((n) => n + 1);
      setTextBody(editingCampaign.textBody || "");
      setShowTextBody(Boolean(editingCampaign.textBody));
      setCodeFormat(editingCampaign.codeFormat || fallbackCodeFormat);
      const aud = editingCampaign.audience;
      if (aud?.mode === "ALL") {
        setAudienceMode("ALL");
        setFilterQ("");
        setFieldFilterDraft({});
        setSelectedAttendeeIds([]);
      } else if (aud?.mode === "FILTER") {
        setAudienceMode("FILTER");
        setFilterQ(aud.q ?? "");
        const draft: Record<string, string> = {};
        if (aud.fieldFilters) {
          for (const [k, v] of Object.entries(aud.fieldFilters)) {
            draft[k] = String(v);
          }
        }
        setFieldFilterDraft(draft);
        setSelectedAttendeeIds([]);
      } else if (aud?.mode === "SELECTED") {
        setAudienceMode("SELECTED");
        setFilterQ("");
        setFieldFilterDraft({});
        setSelectedAttendeeIds(aud.attendeeIds ?? []);
      } else {
        setAudienceMode("KEEP");
        setFilterQ("");
        setFieldFilterDraft({});
        setSelectedAttendeeIds([]);
      }
    } else {
      setName("");
      setSubject(eventName ? `Your ${eventName} Pass · {{order_id}}` : "Your Event Pass · {{order_id}}");
      setHtmlBody(DEFAULT_HTML_TEMPLATE);
      setEditorResetSignal((n) => n + 1);
      setTextBody("");
      setShowTextBody(false);
      setAudienceMode("ALL");
      setFilterQ("");
      setFieldFilterDraft({});
      setSelectedAttendeeIds([]);
    }
    setFormError(null);
    setConfirmExclusion(null);
    void loadComposerMeta();
  }, [eventId, eventName, editingCampaign, fallbackCodeFormat, loadComposerMeta]);

  useEffect(() => {
    if (!testEmail && defaultEmail) setTestEmail(defaultEmail);
  }, [defaultEmail, testEmail]);

  const loadPickerAttendees = useCallback(
    async (queryText: string) => {
      if (!canViewAttendees) return;
      setPickerLoading(true);
      try {
        const res = await api.listEventAttendees(eventId, {
          page: 1,
          pageSize: 50,
          q: queryText.trim() || undefined,
          sortBy: "name",
          sortOrder: "asc",
        });
        setPickerRows(res.items);
      } catch {
        setPickerRows([]);
      } finally {
        setPickerLoading(false);
      }
    },
    [eventId, canViewAttendees]
  );

  useEffect(() => {
    if (canViewAttendees) {
      void loadPickerAttendees("");
    }
  }, [canViewAttendees, loadPickerAttendees]);

  const insertTokenInSubject = (token: string) => {
    setSubject((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${token}`);
  };

  const subjectVariables = useMemo(
    () => variables.filter((v) => v.key !== "code_image" && v.key !== "user_name"),
    [variables]
  );

  const allowedTemplateKeys = useMemo(() => {
    const keys = new Set<string>(variables.map((v) => v.key));
    if (keys.size === 0) {
      for (const k of STANDARD_TEMPLATE_KEYS) keys.add(k);
    }
    return keys;
  }, [variables]);

  const buildAudienceSpec = (): { spec?: MailAudienceSpec; error?: string } => {
    if (audienceMode === "KEEP") {
      return {};
    }
    if (audienceMode === "ALL") {
      return { spec: { mode: "ALL" } };
    }
    if (audienceMode === "SELECTED") {
      if (selectedAttendeeIds.length === 0) {
        return { error: "Select at least one attendee for Selected audience mode." };
      }
      if (selectedAttendeeIds.length > 5000) {
        return { error: "Selected audience cannot exceed 5,000 attendees." };
      }
      return { spec: { mode: "SELECTED", attendeeIds: selectedAttendeeIds } };
    }

    const typed: Record<string, string | number | boolean> = {};
    for (const field of activeFields) {
      const raw = (fieldFilterDraft[field.fieldKey] ?? "").trim();
      if (!raw) continue;
      if (field.dataType === "NUMBER") {
        const n = Number(raw);
        if (!Number.isFinite(n)) {
          return { error: `${field.fieldName} filter must be a valid number.` };
        }
        typed[field.fieldKey] = n;
      } else if (field.dataType === "BOOLEAN") {
        if (raw === "true") typed[field.fieldKey] = true;
        else if (raw === "false") typed[field.fieldKey] = false;
      } else {
        typed[field.fieldKey] = raw;
      }
    }

    if (!filterQ.trim() && Object.keys(typed).length === 0) {
      return { error: "Enter a search query or at least one field filter." };
    }

    return {
      spec: {
        mode: "FILTER",
        ...(filterQ.trim() ? { q: filterQ.trim() } : {}),
        ...(Object.keys(typed).length > 0 ? { fieldFilters: typed } : {}),
      },
    };
  };

  const validateTemplateFields = (): string | null => {
    if (!subject.trim()) return "Email subject is required.";
    if (!htmlBody.trim()) return "Email body is required.";
    const securityErrors = validateEmailTemplateSecurity(subject, htmlBody, textBody);
    if (securityErrors.length > 0) return securityErrors[0];
    const placeholderCheck = validateTemplatePlaceholdersClient(allowedTemplateKeys, {
      subject,
      htmlBody,
      textBody,
    });
    if (!placeholderCheck.ok && placeholderCheck.errors.length > 0) {
      return placeholderCheck.errors[0];
    }
    return null;
  };

  const handlePreview = async () => {
    setFormError(null);
    const tplErr = validateTemplateFields();
    if (tplErr) {
      setFormError(tplErr);
      return;
    }

    setPreviewing(true);
    try {
      const data = await api.previewMail(eventId, {
        subject: subject.trim(),
        htmlBody,
        ...(textBody.trim() ? { textBody } : {}),
        codeFormat,
        ...(audienceMode === "SELECTED" && selectedAttendeeIds[0]
          ? { attendeeId: selectedAttendeeIds[0] }
          : {}),
      });
      setPreviewMode("html");
      setPreviewData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to render preview";
      setFormError(msg);
      toast(msg, "error");
    } finally {
      setPreviewing(false);
    }
  };

  const handleOpenTest = () => {
    setFormError(null);
    const tplErr = validateTemplateFields();
    if (tplErr) {
      setFormError(tplErr);
      return;
    }
    setTestError(null);
    setTestModalOpen(true);
  };

  const handleSendTest = async (e: FormEvent) => {
    e.preventDefault();
    setTestError(null);
    const recipient = testEmail.trim();
    if (!recipient) {
      setTestError("Recipient email is required.");
      return;
    }

    setSendingTest(true);
    try {
      const { result, message } = await api.sendTestMail(eventId, {
        toEmail: recipient,
        subject: subject.trim(),
        htmlBody,
        ...(textBody.trim() ? { textBody } : {}),
        codeFormat,
        ...(audienceMode === "SELECTED" && selectedAttendeeIds[0]
          ? { attendeeId: selectedAttendeeIds[0] }
          : {}),
      });
      toast(message || `Test email sent to ${recipient}`, "success");
      setTestModalOpen(false);
      onQuotaChanged(result.quota);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        const details = err.details as
          | { retryAfterMs?: number; nextResetAt?: string }
          | undefined;
        if (err.status === 429 || err.code === "RATE_LIMIT_EXCEEDED") {
          const waitSec =
            typeof details?.retryAfterMs === "number"
              ? Math.max(1, Math.ceil(details.retryAfterMs / 1000))
              : err.retryAfter;
          setTestError(
            waitSec
              ? `Rate limit reached. Wait ${waitSec}s and try again.`
              : err.message || "Rate limit reached. Try again shortly."
          );
        } else if (err.code === "DAILY_QUOTA_EXHAUSTED") {
          setTestError(
            details?.nextResetAt
              ? `${err.message} Resets ${fmtTime(details.nextResetAt)}.`
              : err.message
          );
        } else {
          setTestError(err.message);
        }
      } else {
        setTestError(err instanceof Error ? err.message : "Failed to send test email");
      }
    } finally {
      setSendingTest(false);
    }
  };

  const submitCampaign = async (
    options: { startImmediately: boolean; saveAsDraft?: boolean },
    confirmExcludeInvalid = false
  ) => {
    const { startImmediately } = options;
    const saveAsDraft = options.saveAsDraft ?? !startImmediately;
    setFormError(null);
    if (!name.trim()) {
      setFormError("Campaign name is required.");
      return;
    }
    const tplErr = validateTemplateFields();
    if (tplErr) {
      setFormError(tplErr);
      return;
    }
    const { spec, error: audErr } = buildAudienceSpec();
    if (audErr) {
      setFormError(audErr);
      return;
    }
    if (!isEditing && !spec) {
      setFormError("Invalid audience configuration.");
      return;
    }

    setCreating(true);
    try {
      if (isEditing && editingCampaign) {
        const updatePayload: UpdateMailCampaignInput = {
          name: name.trim(),
          subject: subject.trim(),
          htmlBody,
          ...(textBody.trim()
            ? { textBody }
            : editingCampaign.textBody
            ? { textBody: "" }
            : {}),
          codeFormat,
          ...(spec ? { audience: spec } : {}),
          saveAsDraft,
          confirmExcludeInvalid,
        };
        const { campaign, message } = await api.updateMailCampaign(
          eventId,
          editingCampaign.id,
          updatePayload
        );
        setConfirmExclusion(null);
        toast(message || "Campaign updated", "success");
        onCampaignUpdated?.(campaign, startImmediately);
        return;
      }

      const payload: CreateMailCampaignInput = {
        name: name.trim(),
        subject: subject.trim(),
        htmlBody,
        ...(textBody.trim() ? { textBody } : {}),
        codeFormat,
        audience: spec!,
        confirmExcludeInvalid,
        saveAsDraft,
      };
      const { campaign, message } = await api.createMailCampaign(eventId, payload);
      setConfirmExclusion(null);
      toast(message || "Campaign created", "success");
      onCampaignCreated(campaign, startImmediately);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.code === "RECIPIENT_CONFIRMATION_REQUIRED") {
        const details = (err.details || {}) as MailAudienceSummary;
        setConfirmExclusion({ summary: details, startImmediately, saveAsDraft });
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : isEditing
            ? "Failed to update campaign"
            : "Failed to create campaign";
        setFormError(msg);
        toast(msg, "error");
      }
    } finally {
      setCreating(false);
    }
  };

  const blocked = readiness ? !readiness.canSend : false;
  const hasActiveFilters =
    Boolean(filterQ.trim()) || Object.values(fieldFilterDraft).some((v) => v.trim() !== "");
  const allPickerSelected =
    pickerRows.length > 0 && pickerRows.every((r) => selectedAttendeeIds.includes(r.id));

  const toggleSelectedAttendee = (id: string) => {
    setSelectedAttendeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {formError && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {formError}
        </div>
      )}

      {isEditing && editingCampaign && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-400/25 bg-sky-500/10 px-4 py-3 text-xs text-sky-100">
          <div>
            Editing <strong className="text-white">{editingCampaign.name}</strong> ({editingCampaign.status})
          </div>
          {onCancelEdit && (
            <button
              type="button"
              className="btn py-1 px-3 text-xs"
              disabled={creating}
              onClick={onCancelEdit}
            >
              Cancel Edit
            </button>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Left: Message & Template */}
        <div className="card p-6 space-y-6 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <h2 className="text-base font-semibold text-white">
              {isEditing ? "Edit Campaign" : "Compose Email"}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn py-1.5 px-3 text-xs"
                onClick={() => {
                  setSubject(
                    eventName
                      ? `Your ${eventName} Pass · {{order_id}}`
                      : "Your Event Pass · {{order_id}}"
                  );
                  setHtmlBody(DEFAULT_HTML_TEMPLATE);
                  setEditorResetSignal((n) => n + 1);
                  toast("Starter ticket template loaded", "info");
                }}
              >
                Starter Template
              </button>
              <button
                type="button"
                className="btn py-1.5 px-3 text-xs text-zinc-400"
                disabled={!htmlBody.trim()}
                onClick={() => {
                  setHtmlBody("");
                  setEditorResetSignal((n) => n + 1);
                }}
              >
                Clear Body
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="mail-campaign-name">
                Campaign Name *
              </label>
              <input
                id="mail-campaign-name"
                type="text"
                className="input"
                placeholder="e.g. Pass Dispatch"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <span className="label">Pass Code Format</span>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-1">
                {(["BARCODE", "QR"] as const).map((fmt) => {
                  const active = codeFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setCodeFormat(fmt)}
                      className={`rounded-lg py-2 text-xs font-semibold transition-all duration-150 ${
                        active
                          ? "bg-[#9ef587]/15 text-[#9ef587] ring-1 ring-inset ring-[#9ef587]/40"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      {fmt === "QR" ? "QR Code" : "Barcode"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="label" htmlFor="mail-subject">
              Subject *
            </label>
            <input
              id="mail-subject"
              type="text"
              className="input"
              placeholder="e.g. Your Pass for {{event_name}}"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            {subjectVariables.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-zinc-500">Insert:</span>
                {subjectVariables.slice(0, 5).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => insertTokenInSubject(v.token)}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-[#9ef587]/40 hover:bg-[#9ef587]/10 hover:text-[#9ef587]"
                    title={`Inserts ${v.token} (${v.sampleValue})`}
                  >
                    + {v.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="label !mb-0">Email Content *</span>
              {varsLoading && <span className="text-[11px] text-zinc-400">Loading fields...</span>}
            </div>

            <EmailRichTextEditor
              value={htmlBody}
              onChange={setHtmlBody}
              variables={variables}
              codeFormat={codeFormat}
              subject={subject}
              textBody={textBody}
              eventName={eventName}
              eventDate={eventDate}
              sampleAttendees={pickerRows}
              resetSignal={editorResetSignal}
              onRequestServerPreview={() => void handlePreview()}
              serverPreviewLoading={previewing}
            />
          </div>

          <div>
            <button
              type="button"
              className="btn py-1.5 px-3 text-xs text-zinc-300"
              onClick={() => setShowTextBody((v) => !v)}
            >
              {showTextBody ? "Hide Plain Text Fallback" : "+ Plain Text Fallback (Optional)"}
            </button>
            {showTextBody && (
              <textarea
                rows={4}
                className="input mt-2 font-mono text-xs"
                placeholder="Auto-generated from HTML if left empty"
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
              />
            )}
          </div>
        </div>

        {/* Right: Audience + Actions */}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Audience</h3>
              {audienceMode === "ALL" && readiness && (
                <span className="rounded-lg bg-[#9ef587]/10 px-2 py-0.5 font-mono text-[11px] text-[#9ef587] tabular-nums">
                  {readiness.summary.eligibleCount} eligible
                </span>
              )}
              {audienceMode === "SELECTED" && (
                <span className="rounded-lg bg-[#9ef587]/10 px-2 py-0.5 font-mono text-[11px] text-[#9ef587] tabular-nums">
                  {selectedAttendeeIds.length} picked
                </span>
              )}
            </div>

            <div className="space-y-2">
              {(
                [
                  ...(isEditing && !editingCampaign?.audience
                    ? [{ id: "KEEP", label: "Keep Current Audience" }]
                    : []),
                  { id: "ALL", label: "All Active Attendees" },
                  { id: "FILTER", label: "Filtered Audience" },
                  ...(canViewAttendees
                    ? [{ id: "SELECTED", label: "Select Attendees" }]
                    : []),
                ] as { id: "KEEP" | "ALL" | "FILTER" | "SELECTED"; label: string }[]
              ).map((opt) => {
                const active = audienceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudienceMode(opt.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all duration-150 ${
                      active
                        ? "border-[#9ef587]/45 bg-[#9ef587]/12 text-white shadow-[inset_0_1px_0_rgba(158,245,135,0.15)]"
                        : "border-white/10 bg-white/[0.025] text-zinc-300 hover:border-white/20 hover:bg-white/[0.05]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.id === "ALL" && readiness && (
                      <span className="font-mono text-[11px] text-[#9ef587] tabular-nums">
                        {readiness.summary.eligibleCount}
                      </span>
                    )}
                    {opt.id === "SELECTED" && selectedAttendeeIds.length > 0 && (
                      <span className="font-mono text-[11px] text-[#9ef587] tabular-nums">
                        {selectedAttendeeIds.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {audienceMode === "FILTER" && (
              <div className="space-y-3 border-t border-white/[0.08] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">Filter Criteria</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="btn py-1 px-2.5 text-[11px]"
                      onClick={() => {
                        setFilterQ("");
                        setFieldFilterDraft({});
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="aud-q">
                    Search Query
                  </label>
                  <input
                    id="aud-q"
                    type="text"
                    className="input text-xs"
                    placeholder="Name, Order ID, or Scan ID..."
                    value={filterQ}
                    onChange={(e) => setFilterQ(e.target.value)}
                  />
                </div>

                {activeFields.slice(0, 6).map((field) => (
                  <div key={field.fieldKey}>
                    <label className="label" htmlFor={`aud-fld-${field.fieldKey}`}>
                      {field.fieldName}
                    </label>
                    {field.dataType === "SELECT" || field.dataType === "MULTI_SELECT" ? (
                      <select
                        id={`aud-fld-${field.fieldKey}`}
                        className="input text-xs"
                        value={fieldFilterDraft[field.fieldKey] ?? ""}
                        onChange={(e) =>
                          setFieldFilterDraft((prev) => ({
                            ...prev,
                            [field.fieldKey]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Any</option>
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.dataType === "BOOLEAN" ? (
                      <select
                        id={`aud-fld-${field.fieldKey}`}
                        className="input text-xs"
                        value={fieldFilterDraft[field.fieldKey] ?? ""}
                        onChange={(e) =>
                          setFieldFilterDraft((prev) => ({
                            ...prev,
                            [field.fieldKey]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Any</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </select>
                    ) : (
                      <input
                        id={`aud-fld-${field.fieldKey}`}
                        type="text"
                        className="input text-xs"
                        placeholder={`Exact ${field.fieldName}...`}
                        value={fieldFilterDraft[field.fieldKey] ?? ""}
                        onChange={(e) =>
                          setFieldFilterDraft((prev) => ({
                            ...prev,
                            [field.fieldKey]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {audienceMode === "SELECTED" && canViewAttendees && (
              <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadPickerAttendees(pickerSearch);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    className="input text-xs"
                    placeholder="Find attendee..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                  />
                  <button type="submit" className="btn py-1.5 px-3 text-xs">
                    Find
                  </button>
                </form>

                {pickerRows.length > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="btn py-1 px-2.5 text-[11px]"
                      onClick={() => {
                        if (allPickerSelected) {
                          const shownIds = new Set(pickerRows.map((r) => r.id));
                          setSelectedAttendeeIds((prev) => prev.filter((id) => !shownIds.has(id)));
                        } else {
                          setSelectedAttendeeIds((prev) => {
                            const next = new Set(prev);
                            for (const r of pickerRows) next.add(r.id);
                            return Array.from(next);
                          });
                        }
                      }}
                    >
                      {allPickerSelected ? "Unselect Visible" : "Select Visible"}
                    </button>
                    {selectedAttendeeIds.length > 0 && (
                      <button
                        type="button"
                        className="btn py-1 px-2.5 text-[11px] text-zinc-400"
                        onClick={() => setSelectedAttendeeIds([])}
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                )}

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {pickerLoading ? (
                    <BrandLoader compact label="Loading..." />
                  ) : pickerRows.length === 0 ? (
                    <div className="text-xs text-zinc-500 py-2">No matching attendees.</div>
                  ) : (
                    pickerRows.map((a) => {
                      const checked = selectedAttendeeIds.includes(a.id);
                      return (
                        <label
                          key={a.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                            checked
                              ? "border-[#9ef587]/40 bg-[#9ef587]/10 text-white"
                              : "border-white/[0.07] bg-black/25 text-zinc-300 hover:bg-white/[0.04]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              className="accent-[#9ef587]"
                              checked={checked}
                              onChange={() => toggleSelectedAttendee(a.id)}
                            />
                            <span className="truncate font-medium">{a.name}</span>
                          </div>
                          <code className="shrink-0 font-mono text-[10px] text-zinc-400">
                            {a.orderId}
                          </code>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Actions Card */}
          <div className="card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Send &amp; Save</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn justify-center text-xs"
                disabled={previewing}
                onClick={() => void handlePreview()}
              >
                {previewing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Preview
              </button>

              <button
                type="button"
                className="btn justify-center text-xs"
                disabled={blocked || Boolean(readiness && !readiness.smtpConfigured)}
                onClick={handleOpenTest}
              >
                Send Test
              </button>
            </div>

            {isEditing ? (
              <>
                <button
                  type="button"
                  className="btn w-full justify-center text-xs"
                  disabled={creating || blocked}
                  onClick={() => void submitCampaign({ startImmediately: false, saveAsDraft: true })}
                >
                  Save as Draft
                </button>

                <button
                  type="button"
                  className="btn btn-primary w-full justify-center text-xs"
                  disabled={creating || blocked}
                  onClick={() => void submitCampaign({ startImmediately: false, saveAsDraft: false })}
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes (Ready)"
                  )}
                </button>

                <button
                  type="button"
                  className="btn w-full justify-center text-xs border-[#9ef587]/35 bg-[#9ef587]/10 text-[#9ef587] hover:bg-[#9ef587]/20"
                  disabled={creating || blocked || Boolean(readiness && !readiness.smtpConfigured)}
                  onClick={() => void submitCampaign({ startImmediately: true, saveAsDraft: false })}
                >
                  Save &amp; Start Sending
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn w-full justify-center text-xs"
                  disabled={creating || blocked}
                  onClick={() => void submitCampaign({ startImmediately: false, saveAsDraft: true })}
                >
                  Save as Draft
                </button>

                <button
                  type="button"
                  className="btn btn-primary w-full justify-center"
                  disabled={creating || blocked || Boolean(readiness && !readiness.smtpConfigured)}
                  onClick={() => void submitCampaign({ startImmediately: true, saveAsDraft: false })}
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create & Start Sending"
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* PREVIEW MODAL */}
      {previewData && (
        <Modal
          wide
          title="Email Preview"
          onClose={() => setPreviewData(null)}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs">
              <div>
                <span className="text-zinc-400">Subject: </span>
                <span className="font-semibold text-white">{previewData.subject}</span>
              </div>
              <span className="rounded-lg border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[11px] text-[#9ef587]">
                {previewData.attachmentFilename}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              {previewData.sampleAttendee ? (
                <span className="text-xs text-zinc-400">
                  Sample: <strong className="text-zinc-200">{previewData.sampleAttendee.name}</strong> ({previewData.sampleAttendee.orderId})
                </span>
              ) : (
                <span />
              )}
              <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-0.5">
                {(["html", "text"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPreviewMode(mode)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      previewMode === mode
                        ? "bg-[#9ef587] text-[#07130a] font-semibold"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {mode === "html" ? "HTML" : "Plain Text"}
                  </button>
                ))}
              </div>
            </div>

            {previewMode === "html" ? (
              <iframe
                srcDoc={buildPreviewSrcDoc(previewData.html)}
                sandbox=""
                title="Rendered email preview"
                className="h-80 w-full rounded-xl border border-white/10 bg-white"
              />
            ) : (
              <pre className="max-h-80 overflow-auto rounded-xl border border-white/10 bg-black/45 p-4 font-mono text-xs text-zinc-200 whitespace-pre-wrap">
                {previewData.text}
              </pre>
            )}
          </div>
        </Modal>
      )}

      {/* SEND TEST EMAIL MODAL */}
      {testModalOpen && (
        <Modal
          title="Send Test Email"
          onClose={() => {
            if (!sendingTest) setTestModalOpen(false);
          }}
        >
          <form onSubmit={handleSendTest} className="space-y-4">
            {testError && (
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
                {testError}
              </div>
            )}

            <div>
              <label className="label" htmlFor="test-email-to">
                Recipient Email *
              </label>
              <input
                id="test-email-to"
                type="email"
                className="input"
                placeholder="admin@example.com"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={sendingTest}
                onClick={() => setTestModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={sendingTest}>
                {sendingTest ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Test"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* CONFIRM INVALID/MISSING EXCLUSION MODAL */}
      {confirmExclusion && (
        <Modal
          title="Exclude Ineligible Attendees?"
          onClose={() => {
            if (!creating) setConfirmExclusion(null);
          }}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-center">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <div className="text-[11px] text-zinc-400">Selected</div>
                <div className="mt-1 text-lg font-bold text-white tabular-nums">
                  {confirmExclusion.summary.totalSelected}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3">
                <div className="text-[11px] text-zinc-300">Eligible</div>
                <div className="mt-1 text-lg font-bold text-[#9ef587] tabular-nums">
                  {confirmExclusion.summary.eligibleCount}
                </div>
              </div>
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-3">
                <div className="text-[11px] text-amber-200">Missing Email</div>
                <div className="mt-1 text-lg font-bold text-amber-300 tabular-nums">
                  {confirmExclusion.summary.missingEmailCount ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-rose-400/20 bg-rose-500/10 p-3">
                <div className="text-[11px] text-rose-200">Invalid Email</div>
                <div className="mt-1 text-lg font-bold text-rose-300 tabular-nums">
                  {confirmExclusion.summary.invalidEmailCount ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-orange-400/20 bg-orange-500/10 p-3">
                <div className="text-[11px] text-orange-200">Duplicate</div>
                <div className="mt-1 text-lg font-bold text-orange-300 tabular-nums">
                  {confirmExclusion.summary.duplicateEmailCount ?? 0}
                </div>
              </div>
            </div>

            {(() => {
              const samples = [
                ...(confirmExclusion.summary.samples?.missing || []),
                ...(confirmExclusion.summary.samples?.invalid || []),
                ...(confirmExclusion.summary.samples?.duplicate || []),
              ].slice(0, 6);
              if (samples.length === 0) return null;
              return (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/[0.08] bg-black/30 p-3 space-y-1.5 text-xs">
                  {samples.map((s) => (
                    <div key={`${s.attendeeId}-${s.reason}`} className="flex justify-between gap-2">
                      <span className="text-zinc-200 truncate">
                        {s.name} ({s.orderId})
                      </span>
                      <span className="shrink-0 text-amber-300">{s.reason}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={creating}
                onClick={() => setConfirmExclusion(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={creating || confirmExclusion.summary.eligibleCount === 0}
                onClick={() =>
                  void submitCampaign(
                    {
                      startImmediately: confirmExclusion.startImmediately,
                      saveAsDraft: confirmExclusion.saveAsDraft,
                    },
                    true
                  )
                }
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming...
                  </>
                ) : (
                  `Exclude ${confirmExclusion.summary.excludedCount} & Continue`
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
