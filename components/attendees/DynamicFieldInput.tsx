"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import type {
  AttendeeCustomValue,
  AttendeeFieldDefinition,
} from "@/lib/types";

export {
  FIELD_KEY_REGEX,
  DATA_TYPE_LABELS,
  isValidCalendarDate,
  isValidEmail,
  suggestFieldKey,
  toFormInputValue,
  formatCustomValuePlain,
  buildValidatedCustomValues,
} from "@/lib/attendeeFields";

export function formatCustomValue(
  value: AttendeeCustomValue | undefined,
  field?: AttendeeFieldDefinition
): ReactNode {
  if (value === undefined || value === null || value === "") {
    return <span className="text-xs text-zinc-500">—</span>;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-xs text-zinc-500">—</span>;
    }
    return (
      <div className="flex flex-wrap gap-1">
        {value.map((item) => (
          <span
            key={String(item)}
            className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-zinc-200"
          >
            {String(item)}
          </span>
        ))}
      </div>
    );
  }

  if (typeof value === "boolean" || field?.dataType === "BOOLEAN") {
    const boolVal = value === true || value === "true";
    return <Badge value={boolVal ? "Yes" : "No"} />;
  }

  if (field?.dataType === "DATE" && typeof value === "string") {
    return <span className="text-xs text-zinc-200 tabular-nums">{fmtDate(value)}</span>;
  }

  if (field?.dataType === "SELECT") {
    return <Badge value={String(value)} />;
  }

  if (field?.dataType === "NUMBER" || typeof value === "number") {
    return <span className="font-mono text-xs text-zinc-200 tabular-nums">{String(value)}</span>;
  }

  return <span className="text-xs text-zinc-200">{String(value)}</span>;
}

export function DynamicFieldControl({
  id,
  field,
  value,
  onChange,
  disabled = false,
}: {
  id: string;
  field: AttendeeFieldDefinition;
  value: string | string[];
  onChange: (next: string | string[]) => void;
  disabled?: boolean;
}) {
  if (field.dataType === "BOOLEAN") {
    return (
      <select
        id={id}
        className="input"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={field.isRequired}
      >
        <option value="">{field.isRequired ? "Select Yes / No..." : "Not Specified"}</option>
        <option value="true">Yes (true)</option>
        <option value="false">No (false)</option>
      </select>
    );
  }

  if (field.dataType === "SELECT") {
    const opts = field.options ?? [];
    return (
      <select
        id={id}
        className="input"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={field.isRequired}
      >
        <option value="">{field.isRequired ? `Select ${field.fieldName}...` : "Not Specified"}</option>
        {opts.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  }

  if (field.dataType === "MULTI_SELECT") {
    const opts = field.options ?? [];
    const selected = Array.isArray(value) ? value : [];
    const toggle = (opt: string) => {
      if (disabled) return;
      if (selected.includes(opt)) {
        onChange(selected.filter((x) => x !== opt));
      } else {
        onChange([...selected, opt]);
      }
    };

    return (
      <div
        id={id}
        className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-black/35 p-2.5"
      >
        {opts.length === 0 ? (
          <span className="text-xs text-zinc-500">No options configured</span>
        ) : (
          opts.map((opt) => {
            const active = selected.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                disabled={disabled}
                onClick={() => toggle(opt)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#9ef587]/50 bg-[#9ef587]/15 text-[#9ef587]"
                    : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
                }`}
              >
                {opt}
              </button>
            );
          })
        )}
      </div>
    );
  }

  if (field.dataType === "DATE") {
    return (
      <input
        id={id}
        type="date"
        className="input"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={field.isRequired}
      />
    );
  }

  if (field.dataType === "NUMBER") {
    return (
      <input
        id={id}
        type="number"
        step="any"
        className="input tabular-nums"
        placeholder={`Enter ${field.fieldName}...`}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={field.isRequired}
      />
    );
  }

  if (field.dataType === "EMAIL") {
    return (
      <input
        id={id}
        type="email"
        className="input"
        placeholder="name@example.com"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={field.isRequired}
      />
    );
  }

  return (
    <input
      id={id}
      type="text"
      className="input"
      placeholder={`Enter ${field.fieldName}...`}
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      required={field.isRequired}
    />
  );
}
