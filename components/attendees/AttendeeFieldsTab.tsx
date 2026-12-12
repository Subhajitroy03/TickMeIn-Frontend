"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import { Badge, Modal, Table } from "@/components/ui";
import * as api from "@/lib/api";
import type {
  AttendeeCustomValue,
  AttendeeFieldDataType,
  AttendeeFieldDefinition,
  CreateAttendeeFieldInput,
  UpdateAttendeeFieldInput,
} from "@/lib/types";
import {
  DATA_TYPE_LABELS,
  FIELD_KEY_REGEX,
  formatCustomValue,
  isValidCalendarDate,
  isValidEmail,
  suggestFieldKey,
} from "./DynamicFieldInput";

const DATA_TYPES: AttendeeFieldDataType[] = [
  "STRING",
  "NUMBER",
  "EMAIL",
  "DATE",
  "BOOLEAN",
  "SELECT",
  "MULTI_SELECT",
];

function mergeTagDraft(
  existing: string[],
  draftText: string,
  maxItems: number
): string[] {
  const parts = draftText
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return existing;

  const next = [...existing];
  for (const part of parts) {
    if (part.length <= 120 && !next.includes(part) && next.length < maxItems) {
      next.push(part);
    }
  }
  return next;
}

function StringTagListEditor({
  label,
  items,
  onChange,
  draft,
  onDraftChange,
  maxItems,
  placeholder,
  helper,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  draft?: string;
  onDraftChange?: (nextDraft: string) => void;
  maxItems: number;
  placeholder: string;
  helper?: string;
}) {
  const [internalDraft, setInternalDraft] = useState("");
  const activeDraft = draft !== undefined ? draft : internalDraft;
  const setActiveDraft = (val: string) => {
    if (onDraftChange) onDraftChange(val);
    else setInternalDraft(val);
  };

  const addItems = () => {
    if (!activeDraft.trim()) return;
    const next = mergeTagDraft(items, activeDraft, maxItems);
    if (next.length !== items.length) {
      onChange(next);
    }
    setActiveDraft("");
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="label !mb-0">{label}</span>
        <span className="text-[11px] text-zinc-500 tabular-nums">
          {items.length}/{maxItems}
        </span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          className="input text-xs"
          placeholder={placeholder}
          value={activeDraft}
          disabled={items.length >= maxItems}
          onChange={(e) => setActiveDraft(e.target.value)}
          onBlur={addItems}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItems();
            }
          }}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={addItems}
          disabled={!activeDraft.trim() || items.length >= maxItems}
          className="btn py-1.5 px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/30 p-2">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.07] px-2.5 py-1 text-xs text-zinc-100"
            >
              <span>{item}</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(items.filter((x) => x !== item))}
                className="text-zinc-400 hover:text-rose-300"
                aria-label={`Remove ${item}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {helper && <p className="text-[11px] text-zinc-500">{helper}</p>}
    </div>
  );
}

interface FieldFormState {
  fieldKey: string;
  fieldName: string;
  dataType: AttendeeFieldDataType;
  isRequired: boolean;
  displayOrder: string;
  options: string[];
  excelAliases: string[];
  defaultStr: string;
  defaultMulti: string[];
}

function emptyFieldForm(nextDisplayOrder: number): FieldFormState {
  return {
    fieldKey: "",
    fieldName: "",
    dataType: "STRING",
    isRequired: false,
    displayOrder: String(nextDisplayOrder),
    options: [],
    excelAliases: [],
    defaultStr: "",
    defaultMulti: [],
  };
}

function fieldToForm(field: AttendeeFieldDefinition): FieldFormState {
  let defaultStr = "";
  let defaultMulti: string[] = [];
  if (field.defaultValue !== undefined && field.defaultValue !== null) {
    if (field.dataType === "MULTI_SELECT" && Array.isArray(field.defaultValue)) {
      defaultMulti = field.defaultValue.map(String);
    } else if (field.dataType === "BOOLEAN") {
      defaultStr = field.defaultValue === true || field.defaultValue === "true" ? "true" : "false";
    } else {
      defaultStr = String(field.defaultValue);
    }
  }
  return {
    fieldKey: field.fieldKey,
    fieldName: field.fieldName,
    dataType: field.dataType,
    isRequired: field.isRequired,
    displayOrder: String(field.displayOrder ?? 0),
    options: Array.isArray(field.options) ? field.options : [],
    excelAliases: Array.isArray(field.excelAliases) ? field.excelAliases : [],
    defaultStr,
    defaultMulti,
  };
}

function parseDefaultValue(
  form: FieldFormState,
  mode: "create" | "edit"
): { value: AttendeeCustomValue | undefined; error?: string } {
  if (form.dataType === "MULTI_SELECT") {
    if (form.defaultMulti.length === 0) {
      return { value: mode === "edit" ? null : undefined };
    }
    const invalid = form.defaultMulti.filter((opt) => !form.options.includes(opt));
    if (invalid.length > 0) {
      return { value: undefined, error: "Default options must belong to configured options." };
    }
    return { value: form.defaultMulti };
  }

  const trimmed = form.defaultStr.trim();
  if (!trimmed) {
    return { value: mode === "edit" ? null : undefined };
  }

  switch (form.dataType) {
    case "NUMBER": {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) {
        return { value: undefined, error: "Default value must be a valid finite number." };
      }
      return { value: n };
    }
    case "EMAIL": {
      if (!isValidEmail(trimmed)) {
        return { value: undefined, error: "Default value must be a valid email address." };
      }
      return { value: trimmed };
    }
    case "DATE": {
      if (!isValidCalendarDate(trimmed)) {
        return { value: undefined, error: "Default value must be a real calendar date (YYYY-MM-DD)." };
      }
      return { value: trimmed };
    }
    case "BOOLEAN": {
      if (trimmed === "true") return { value: true };
      if (trimmed === "false") return { value: false };
      return { value: undefined, error: "Default boolean value must be true or false." };
    }
    case "SELECT": {
      if (!form.options.includes(trimmed)) {
        return { value: undefined, error: "Default value must match one of the configured options." };
      }
      return { value: trimmed };
    }
    case "STRING":
    default:
      return { value: trimmed };
  }
}

export default function AttendeeFieldsTab({
  eventId,
  canView,
  canManageFields,
  onSchemaChanged,
  toast,
}: {
  eventId: string;
  canView: boolean;
  canManageFields: boolean;
  onSchemaChanged: () => Promise<void> | void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const [fields, setFields] = useState<AttendeeFieldDefinition[]>([]);
  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);

  // Reorder state (active fields)
  const [orderedKeys, setOrderedKeys] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<AttendeeFieldDefinition | null>(null);
  const [form, setForm] = useState<FieldFormState>(() => emptyFieldForm(0));
  const [optionDraft, setOptionDraft] = useState("");
  const [aliasDraft, setAliasDraft] = useState("");
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(false);
  const [savingField, setSavingField] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Archive / Restore state
  const [archivingField, setArchivingField] = useState<AttendeeFieldDefinition | null>(null);
  const [busyFieldId, setBusyFieldId] = useState<string | null>(null);

  const loadFields = useCallback(async () => {
    if (!canView) {
      setFields([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.listAttendeeFields(eventId, includeArchived);
      setFields(data);
      setOrderedKeys(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load dynamic fields");
    } finally {
      setLoading(false);
    }
  }, [eventId, includeArchived, canView]);

  useEffect(() => {
    void loadFields();
  }, [loadFields]);

  const activeFields = fields.filter((f) => f.isActive);
  const displayedFields =
    !includeArchived && orderedKeys
      ? orderedKeys
          .map((k) => activeFields.find((f) => f.fieldKey === k))
          .filter((f): f is AttendeeFieldDefinition => Boolean(f))
      : fields;

  const moveActiveField = (index: number, delta: -1 | 1) => {
    const keys = orderedKeys ?? activeFields.map((f) => f.fieldKey);
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= keys.length) return;
    const copy = [...keys];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setOrderedKeys(copy);
  };

  const handleSaveOrder = async () => {
    if (!orderedKeys) return;
    setSavingOrder(true);
    try {
      const { fields: updated, message } = await api.reorderAttendeeFields(eventId, orderedKeys);
      if (updated.length > 0) setFields(updated);
      else await loadFields();
      setOrderedKeys(null);
      await onSchemaChanged();
      toast(message || "Field display order updated", "success");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to reorder fields", "error");
    } finally {
      setSavingOrder(false);
    }
  };

  const openCreateModal = () => {
    setEditingField(null);
    setForm(emptyFieldForm(activeFields.length));
    setOptionDraft("");
    setAliasDraft("");
    setKeyManuallyEdited(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (field: AttendeeFieldDefinition) => {
    setEditingField(field);
    setForm(fieldToForm(field));
    setOptionDraft("");
    setAliasDraft("");
    setKeyManuallyEdited(true);
    setFormError(null);
    setModalOpen(true);
  };

  const handleFieldSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const fieldName = form.fieldName.trim();
    const fieldKey = form.fieldKey.trim();
    if (!fieldName) {
      setFormError("Field Name is required.");
      return;
    }

    if (!editingField) {
      if (!FIELD_KEY_REGEX.test(fieldKey)) {
        setFormError(
          "Field Key must start with a lowercase letter and contain only lowercase letters, numbers, and underscores (max 80 chars)."
        );
        return;
      }
    }

    const mergedOptions = mergeTagDraft(form.options, optionDraft, 100);
    const mergedAliases = mergeTagDraft(form.excelAliases, aliasDraft, 30);
    const effectiveForm: FieldFormState = {
      ...form,
      options: mergedOptions,
      excelAliases: mergedAliases,
    };
    if (optionDraft.trim() || aliasDraft.trim()) {
      setForm(effectiveForm);
      setOptionDraft("");
      setAliasDraft("");
    }

    const isChoice = effectiveForm.dataType === "SELECT" || effectiveForm.dataType === "MULTI_SELECT";
    if (isChoice && effectiveForm.options.length === 0) {
      setFormError(`At least one option is required for ${effectiveForm.dataType} fields.`);
      return;
    }

    const parsedDefault = parseDefaultValue(effectiveForm, editingField ? "edit" : "create");
    if (parsedDefault.error) {
      setFormError(parsedDefault.error);
      return;
    }

    const displayOrderNum = Number(effectiveForm.displayOrder);
    const displayOrder = Number.isInteger(displayOrderNum) ? displayOrderNum : 0;

    setSavingField(true);
    try {
      if (!editingField) {
        const payload: CreateAttendeeFieldInput = {
          fieldKey,
          fieldName,
          dataType: effectiveForm.dataType,
          isRequired: effectiveForm.isRequired,
          excelAliases: effectiveForm.excelAliases,
          displayOrder,
        };
        if (isChoice) payload.options = effectiveForm.options;
        if (parsedDefault.value !== undefined) payload.defaultValue = parsedDefault.value;

        const { message } = await api.createAttendeeField(eventId, payload);
        toast(message || `Field "${fieldName}" created`, "success");
      } else {
        const payload: UpdateAttendeeFieldInput = {
          fieldName,
          dataType: effectiveForm.dataType,
          isRequired: effectiveForm.isRequired,
          excelAliases: effectiveForm.excelAliases,
          displayOrder,
        };
        if (isChoice) payload.options = effectiveForm.options;
        if (parsedDefault.value !== undefined) payload.defaultValue = parsedDefault.value;

        const { message } = await api.updateAttendeeField(eventId, editingField.id, payload);
        toast(message || `Field "${fieldName}" updated`, "success");
      }
      setModalOpen(false);
      await loadFields();
      await onSchemaChanged();
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.code === "DUPLICATE_FIELD_KEY") {
          setFormError(`Field key "${fieldKey}" already exists in this event (including archived fields).`);
        } else if (err.code === "FIELD_CHANGE_INCOMPATIBLE") {
          setFormError(
            err.message ||
              "This field edit is incompatible with existing attendee values."
          );
        } else {
          const details = api.formatApiErrorDetails(err.details);
          setFormError(details.length > 0 ? `${err.message}: ${details.join("; ")}` : err.message);
        }
      } else {
        setFormError(err instanceof Error ? err.message : "Failed to save field");
      }
    } finally {
      setSavingField(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archivingField) return;
    setBusyFieldId(archivingField.id);
    try {
      const { message } = await api.archiveAttendeeField(eventId, archivingField.id);
      toast(message || `Field "${archivingField.fieldName}" archived`, "success");
      setArchivingField(null);
      await loadFields();
      await onSchemaChanged();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to archive field", "error");
    } finally {
      setBusyFieldId(null);
    }
  };

  const handleRestoreField = async (field: AttendeeFieldDefinition) => {
    setBusyFieldId(field.id);
    try {
      const { message } = await api.restoreAttendeeField(eventId, field.id);
      toast(message || `Field "${field.fieldName}" restored`, "success");
      await loadFields();
      await onSchemaChanged();
    } catch (err: unknown) {
      if (
        err instanceof api.ApiError &&
        (err.code === "INVALID_FIELD_DEFINITION" || err.code === "FIELD_CHANGE_INCOMPATIBLE")
      ) {
        toast(
          err.message ||
            `Cannot restore "${field.fieldName}": existing attendee data conflicts with its definition.`,
          "error"
        );
      } else {
        toast(err instanceof Error ? err.message : "Failed to restore field", "error");
      }
    } finally {
      setBusyFieldId(null);
    }
  };

  const isChoiceType = form.dataType === "SELECT" || form.dataType === "MULTI_SELECT";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="card p-4" data-tour="fields-toolbar">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-[#9ef587]" />
              <span>Dynamic Attendee Fields</span>
            </div>

            {canView && (
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#9ef587]"
                  checked={includeArchived}
                  onChange={(e) => {
                    setIncludeArchived(e.target.checked);
                    setOrderedKeys(null);
                  }}
                />
                <span>Show archived fields</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {orderedKeys && canManageFields && !includeArchived && (
              <>
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  onClick={() => setOrderedKeys(null)}
                  disabled={savingOrder}
                >
                  Reset Order
                </button>
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3 text-xs"
                  onClick={() => void handleSaveOrder()}
                  disabled={savingOrder}
                >
                  {savingOrder ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      Save Field Order
                    </>
                  )}
                </button>
              </>
            )}

            {canView && (
              <button
                type="button"
                className="btn py-1.5 px-3 text-xs"
                onClick={() => void loadFields()}
                disabled={loading}
                title="Refresh fields"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            )}

            {canManageFields && (
              <button type="button" className="btn btn-primary py-1.5 px-3.5 text-xs" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                Add Field
              </button>
            )}
          </div>
        </div>
      </div>

      {!canView && canManageFields ? (
        <div className="card p-6 text-sm text-zinc-300">
          Viewing fields requires <code className="font-mono text-zinc-200">attendees:view</code>. Use Add Field above to create fields.
        </div>
      ) : (
        <>
          {error && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="card overflow-hidden">
            <Table
              loading={loading}
              rows={displayedFields}
              rowKey={(f) => f.id}
              showExport={false}
              searchPlaceholder="Filter fields..."
              empty="No dynamic fields configured yet."
              cols={[
                ...(canManageFields && !includeArchived
                  ? [
                      {
                        key: "__order",
                        header: "Order",
                        sortable: false,
                        filterable: false,
                        cell: (f: AttendeeFieldDefinition) => {
                          const idx = displayedFields.findIndex((x) => x.id === f.id);
                          return (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                                disabled={idx <= 0 || savingOrder}
                                onClick={() => moveActiveField(idx, -1)}
                                title="Move up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                                disabled={idx >= displayedFields.length - 1 || savingOrder}
                                onClick={() => moveActiveField(idx, 1)}
                                title="Move down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        },
                      },
                    ]
                  : []),
                {
                  header: "Field Name & Key",
                  filterValue: (f) => `${f.fieldName} ${f.fieldKey}`,
                  sortValue: (f) => f.displayOrder,
                  cell: (f) => (
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-100">{f.fieldName}</span>
                        {!f.isActive && <Badge value="Archived" />}
                      </div>
                      <code className="text-[11px] font-mono text-zinc-400">{f.fieldKey}</code>
                    </div>
                  ),
                },
                {
                  header: "Type",
                  filterValue: (f) => f.dataType,
                  cell: (f) => (
                    <span className="rounded-lg border border-white/[0.08] bg-white/[0.05] px-2 py-0.5 font-mono text-xs text-zinc-200">
                      {f.dataType}
                    </span>
                  ),
                },
                {
                  header: "Required",
                  filterValue: (f) => (f.isRequired ? "Required" : "Optional"),
                  cell: (f) =>
                    f.isRequired ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-[#9ef587] ring-1 ring-inset ring-emerald-400/25">
                        <Check className="h-3 w-3" />
                        Required
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-400">Optional</span>
                    ),
                },
                {
                  header: "Options / Default",
                  cell: (f) => (
                    <div className="space-y-1 text-xs">
                      {f.options && f.options.length > 0 && (
                        <div className="max-w-xs truncate text-zinc-300" title={f.options.join(", ")}>
                          {f.options.join(", ")}
                        </div>
                      )}
                      {f.defaultValue !== undefined && f.defaultValue !== null ? (
                        <div className="flex items-center gap-1.5 text-zinc-400">
                          <span>Default:</span>
                          {formatCustomValue(f.defaultValue, f)}
                        </div>
                      ) : !f.options?.length ? (
                        <span className="text-zinc-500">—</span>
                      ) : null}
                    </div>
                  ),
                },
                {
                  header: "Excel Aliases",
                  filterValue: (f) => (f.excelAliases || []).join(", "),
                  cell: (f) =>
                    f.excelAliases?.length ? (
                      <div className="max-w-xs truncate text-xs text-zinc-300" title={f.excelAliases.join(", ")}>
                        {f.excelAliases.join(", ")}
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500">—</span>
                    ),
                },
                ...(canManageFields
                  ? [
                      {
                        header: "Actions",
                        cell: (f: AttendeeFieldDefinition) => {
                          const isBusy = busyFieldId === f.id;
                          return (
                            <div className="flex items-center gap-1.5">
                              {f.isActive ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn py-1 px-2 text-xs"
                                    onClick={() => openEditModal(f)}
                                    title="Edit field"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn py-1 px-2 text-xs border-amber-400/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                                    onClick={() => setArchivingField(f)}
                                    disabled={isBusy}
                                    title="Archive field"
                                  >
                                    <Archive className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="btn py-1 px-2.5 text-xs border-emerald-400/25 bg-emerald-500/15 text-[#9ef587] hover:bg-emerald-500/25"
                                  onClick={() => void handleRestoreField(f)}
                                  disabled={isBusy}
                                  title="Restore archived field"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  )}
                                  Restore
                                </button>
                              )}
                            </div>
                          );
                        },
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </>
      )}

      {/* Create / Edit Field Modal */}
      {modalOpen && (
        <Modal
          wide
          title={editingField ? `Edit Field · ${editingField.fieldName}` : "Add Dynamic Attendee Field"}
          onClose={() => {
            if (!savingField) setModalOpen(false);
          }}
        >
          <form onSubmit={handleFieldSubmit} className="space-y-4">
            {formError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="fld-name">
                  Field Name *
                </label>
                <input
                  id="fld-name"
                  className="input"
                  placeholder="e.g. Meal Preference"
                  maxLength={120}
                  value={form.fieldName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      fieldName: nextName,
                      fieldKey:
                        !editingField && !keyManuallyEdited
                          ? suggestFieldKey(nextName)
                          : prev.fieldKey,
                    }));
                  }}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="fld-key">
                  Field Key * {editingField ? "(immutable)" : "(a-z, 0-9, _)"}
                </label>
                <input
                  id="fld-key"
                  className="input font-mono text-xs"
                  placeholder="e.g. meal_preference"
                  maxLength={80}
                  disabled={Boolean(editingField)}
                  value={form.fieldKey}
                  onChange={(e) => {
                    setKeyManuallyEdited(true);
                    setForm((prev) => ({
                      ...prev,
                      fieldKey: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                    }));
                  }}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="fld-type">
                  Data Type *
                </label>
                <select
                  id="fld-type"
                  className="input"
                  value={form.dataType}
                  onChange={(e) => {
                    const nextType = e.target.value as AttendeeFieldDataType;
                    setForm((prev) => ({
                      ...prev,
                      dataType: nextType,
                      defaultStr: "",
                      defaultMulti: [],
                    }));
                  }}
                >
                  {DATA_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {DATA_TYPE_LABELS[dt]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="fld-order">
                  Display Order
                </label>
                <input
                  id="fld-order"
                  type="number"
                  className="input tabular-nums"
                  value={form.displayOrder}
                  onChange={(e) => setForm((prev) => ({ ...prev, displayOrder: e.target.value }))}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                className="accent-[#9ef587]"
                checked={form.isRequired}
                onChange={(e) => setForm((prev) => ({ ...prev, isRequired: e.target.checked }))}
              />
              <span className="font-medium">Required field</span>
            </label>

            {isChoiceType && (
              <StringTagListEditor
                label="Configured Options *"
                items={form.options}
                draft={optionDraft}
                onDraftChange={setOptionDraft}
                onChange={(nextOpts) =>
                  setForm((prev) => ({
                    ...prev,
                    options: nextOpts,
                    defaultStr:
                      prev.dataType === "SELECT" && !nextOpts.includes(prev.defaultStr)
                        ? ""
                        : prev.defaultStr,
                    defaultMulti: prev.defaultMulti.filter((o) => nextOpts.includes(o)),
                  }))
                }
                maxItems={100}
                placeholder="Type option or comma-separated list (e.g. Male, Female)..."
                helper="Press Enter, click Add, or click outside to add options."
              />
            )}

            {/* Typed Default Value */}
            <div>
              <label className="label" htmlFor="fld-default">
                Default Value (optional)
              </label>
              {form.dataType === "BOOLEAN" ? (
                <select
                  id="fld-default"
                  className="input"
                  value={form.defaultStr}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultStr: e.target.value }))}
                >
                  <option value="">No default</option>
                  <option value="true">Yes (true)</option>
                  <option value="false">No (false)</option>
                </select>
              ) : form.dataType === "SELECT" ? (
                <select
                  id="fld-default"
                  className="input"
                  value={form.defaultStr}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultStr: e.target.value }))}
                >
                  <option value="">No default</option>
                  {form.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : form.dataType === "MULTI_SELECT" ? (
                <div className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-black/35 p-2.5">
                  {form.options.length === 0 ? (
                    <span className="text-xs text-zinc-500">Add options above first</span>
                  ) : (
                    form.options.map((opt) => {
                      const active = form.defaultMulti.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              defaultMulti: active
                                ? prev.defaultMulti.filter((x) => x !== opt)
                                : [...prev.defaultMulti, opt],
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            active
                              ? "border-[#9ef587]/50 bg-[#9ef587]/15 text-[#9ef587]"
                              : "border-white/10 bg-white/[0.04] text-zinc-300"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })
                  )}
                </div>
              ) : form.dataType === "DATE" ? (
                <input
                  id="fld-default"
                  type="date"
                  className="input"
                  value={form.defaultStr}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultStr: e.target.value }))}
                />
              ) : form.dataType === "NUMBER" ? (
                <input
                  id="fld-default"
                  type="number"
                  step="any"
                  className="input tabular-nums"
                  placeholder="Optional numeric default..."
                  value={form.defaultStr}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultStr: e.target.value }))}
                />
              ) : (
                <input
                  id="fld-default"
                  type={form.dataType === "EMAIL" ? "email" : "text"}
                  className="input"
                  placeholder="Optional default value..."
                  value={form.defaultStr}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultStr: e.target.value }))}
                />
              )}
            </div>

            <StringTagListEditor
              label="Excel Aliases (optional)"
              items={form.excelAliases}
              draft={aliasDraft}
              onDraftChange={setAliasDraft}
              onChange={(next) => setForm((prev) => ({ ...prev, excelAliases: next }))}
              maxItems={30}
              placeholder="e.g. Meal, Food Preference"
            />

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={savingField}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingField}>
                {savingField ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingField ? (
                  "Save Field"
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Field
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Archive Field Confirmation Modal */}
      {archivingField && (
        <Modal
          title={`Archive Field · ${archivingField.fieldName}`}
          onClose={() => {
            if (!busyFieldId) setArchivingField(null);
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Archive <code className="font-mono text-white">{archivingField.fieldKey}</code>? Existing values are kept and the field can be restored later.
            </p>
            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={Boolean(busyFieldId)}
                onClick={() => setArchivingField(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn border-amber-400/30 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                disabled={Boolean(busyFieldId)}
                onClick={() => void handleConfirmArchive()}
              >
                {busyFieldId ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Archiving...
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    Archive Field
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
