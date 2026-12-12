"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Barcode,
  Check,
  Loader2,
  Plus,
  QrCode,
  Save,
  Sliders,
  X,
} from "lucide-react";
import { BrandLoader } from "@/components/ui";
import * as api from "@/lib/api";
import type {
  CodeFormat,
  EventAttendeeConfig,
  OrderIdConfig,
  OrderIdMethod,
  OrderIdPreset,
} from "@/lib/types";

const DEFAULT_ORDER_ID_CONFIG: OrderIdConfig = {
  preset: "random_alphanumeric",
  method: "random",
  length: 8,
  uppercase: true,
  lowercase: false,
  numbers: true,
  specialCharacters: false,
  specialCharacterSet: "-_",
  prefix: "",
  separator: "",
};

const PRESET_OPTIONS: { value: OrderIdPreset; label: string; desc: string }[] = [
  { value: "random_alphanumeric", label: "Random Alphanumeric", desc: "Random uppercase + digits" },
  { value: "numeric", label: "Numeric", desc: "Numbers only" },
  { value: "alphanumeric", label: "Alphanumeric", desc: "Uppercase letters and numbers" },
  { value: "prefix_sequential", label: "Prefix Sequential", desc: "Prefix + sequential digits" },
  { value: "custom", label: "Custom", desc: "Full manual configuration" },
];

function computeSampleOrderId(cfg: OrderIdConfig): string {
  const prefix = cfg.prefix || "";
  const sep = cfg.separator || "";
  const totalLen = Math.max(1, Math.min(100, Number(cfg.length) || 8));
  const bodyLen = Math.max(0, totalLen - prefix.length - sep.length);

  if (bodyLen === 0) {
    return `${prefix}${sep}`.slice(0, totalLen);
  }

  let pool = "";
  if (cfg.numbers) pool += "0123456789";
  if (cfg.uppercase) pool += "ABCDEFGHJKLMNPQRSTUVWXYZ";
  if (cfg.lowercase) pool += "abcdefghjkmnpqrstuvwxyz";
  if (cfg.specialCharacters) pool += cfg.specialCharacterSet || "-_";
  if (!pool) pool = "0123456789";

  let body = "";
  if (cfg.method === "sequential") {
    body = "1".padStart(bodyLen, "0").slice(-bodyLen);
  } else {
    for (let i = 0; i < bodyLen; i++) {
      body += pool[(i * 7 + 3) % pool.length];
    }
  }
  return `${prefix}${sep}${body}`;
}

function AliasListEditor({
  label,
  aliases,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  aliases: string[];
  onChange: (next: string[]) => void;
  disabled: boolean;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  const addAlias = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const next = [...aliases];
    for (const part of parts) {
      if (part.length <= 120 && !next.includes(part) && next.length < 30) {
        next.push(part);
      }
    }
    onChange(next);
    setDraft("");
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="label !mb-0">{label}</span>
        <span className="text-[11px] text-zinc-500 tabular-nums">{aliases.length}/30</span>
      </div>

      {!disabled && (
        <div className="flex gap-2">
          <input
            type="text"
            className="input text-xs"
            placeholder={placeholder}
            value={draft}
            disabled={aliases.length >= 30}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={addAlias}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addAlias();
              }
            }}
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={addAlias}
            disabled={!draft.trim() || aliases.length >= 30}
            className="btn py-1.5 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      )}

      {aliases.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/30 p-2">
          {aliases.map((alias) => (
            <span
              key={alias}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs text-zinc-200"
            >
              <span>{alias}</span>
              {!disabled && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onChange(aliases.filter((a) => a !== alias))}
                  className="text-zinc-400 hover:text-rose-300"
                  aria-label={`Remove alias ${alias}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AttendeeConfigTab({
  eventId,
  config,
  loading,
  canView,
  canConfigure,
  onConfigUpdated,
  toast,
}: {
  eventId: string;
  config: EventAttendeeConfig | null;
  loading: boolean;
  canView: boolean;
  canConfigure: boolean;
  onConfigUpdated: (updated: EventAttendeeConfig) => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const [orderIdConfig, setOrderIdConfig] = useState<OrderIdConfig>(DEFAULT_ORDER_ID_CONFIG);
  const [codeFormat, setCodeFormat] = useState<CodeFormat>("BARCODE");
  const [orderIdExcelAliases, setOrderIdExcelAliases] = useState<string[]>([]);
  const [nameExcelAliases, setNameExcelAliases] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (config) {
      setOrderIdConfig({
        ...DEFAULT_ORDER_ID_CONFIG,
        ...config.orderIdConfig,
      });
      setCodeFormat(config.codeFormat || "BARCODE");
      setOrderIdExcelAliases(config.orderIdExcelAliases || []);
      setNameExcelAliases(config.nameExcelAliases || []);
      setError(null);
    } else {
      setOrderIdConfig(DEFAULT_ORDER_ID_CONFIG);
      setCodeFormat("BARCODE");
      setOrderIdExcelAliases(["Order ID"]);
      setNameExcelAliases(["Name"]);
    }
  }, [config, eventId]);

  const applyPreset = (preset: OrderIdPreset) => {
    setOrderIdConfig((prev) => {
      if (preset === "numeric") {
        return {
          ...prev,
          preset,
          method: "random",
          uppercase: false,
          lowercase: false,
          numbers: true,
          specialCharacters: false,
          prefix: "",
          separator: "",
        };
      }
      if (preset === "alphanumeric") {
        return {
          ...prev,
          preset,
          method: "random",
          uppercase: true,
          lowercase: false,
          numbers: true,
          specialCharacters: false,
        };
      }
      if (preset === "prefix_sequential") {
        const prefix = prev.prefix || "EVT";
        const separator = prev.separator || "-";
        return {
          ...prev,
          preset,
          method: "sequential",
          uppercase: false,
          lowercase: false,
          numbers: true,
          specialCharacters: false,
          prefix,
          separator,
          length: Math.max(prev.length || 10, prefix.length + separator.length + 4),
        };
      }
      if (preset === "random_alphanumeric") {
        return {
          ...prev,
          preset,
          method: "random",
          uppercase: true,
          lowercase: false,
          numbers: true,
          specialCharacters: false,
        };
      }
      return { ...prev, preset: "custom" };
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const len = Number(orderIdConfig.length);
    if (!Number.isInteger(len) || len < 1 || len > 100) {
      setError("Order ID length must be an integer between 1 and 100.");
      return;
    }

    if (orderIdConfig.prefix.length > 50) {
      setError("Prefix cannot exceed 50 characters.");
      return;
    }

    if (orderIdConfig.separator.length > 3) {
      setError("Separator cannot exceed 3 characters.");
      return;
    }

    if (orderIdConfig.prefix.length + orderIdConfig.separator.length >= len) {
      setError("Total length must be greater than the combined length of prefix and separator.");
      return;
    }

    if (
      !orderIdConfig.uppercase &&
      !orderIdConfig.lowercase &&
      !orderIdConfig.numbers &&
      !orderIdConfig.specialCharacters
    ) {
      setError("Select at least one character group (uppercase, lowercase, numbers, or special characters).");
      return;
    }

    if (orderIdConfig.specialCharacters) {
      const scSet = orderIdConfig.specialCharacterSet.trim();
      if (!scSet || scSet.length > 8 || !/^[-_]+$/.test(scSet)) {
        setError("When special characters are enabled, specialCharacterSet may only contain '-' and '_' (1 to 8 characters).");
        return;
      }
    }

    setSaving(true);
    try {
      const completeOrderIdConfig: OrderIdConfig = {
        preset: orderIdConfig.preset,
        method: orderIdConfig.method,
        length: len,
        uppercase: orderIdConfig.uppercase,
        lowercase: orderIdConfig.lowercase,
        numbers: orderIdConfig.numbers,
        specialCharacters: orderIdConfig.specialCharacters,
        specialCharacterSet: orderIdConfig.specialCharacters
          ? orderIdConfig.specialCharacterSet
          : orderIdConfig.specialCharacterSet || "-_",
        prefix: orderIdConfig.prefix,
        separator: orderIdConfig.separator,
      };

      const { config: updated, message } = await api.updateEventAttendeeConfig(eventId, {
        orderIdConfig: completeOrderIdConfig,
        codeFormat,
        orderIdExcelAliases,
        nameExcelAliases,
      });
      onConfigUpdated(updated);
      toast(message || "Attendee configuration saved", "success");
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.details) {
        const detailLines = api.formatApiErrorDetails(err.details);
        setError(detailLines.length > 0 ? `${err.message} (${detailLines.join("; ")})` : err.message);
      } else {
        setError(err instanceof Error ? err.message : "Failed to save configuration");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config && canView) {
    return (
      <div className="card p-8">
        <BrandLoader compact label="Loading event attendee configuration..." />
      </div>
    );
  }

  const readOnly = !canConfigure;
  const samplePreview = computeSampleOrderId(orderIdConfig);
  const selectedGroupCount = [
    orderIdConfig.uppercase,
    orderIdConfig.lowercase,
    orderIdConfig.numbers,
    orderIdConfig.specialCharacters,
  ].filter(Boolean).length;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {!canView && canConfigure && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Missing <code className="font-mono">attendees:view</code> — saving replaces existing settings.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Order ID Generation Configuration */}
      <div className="card p-6 space-y-5" data-tour="config-order-id">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2 shrink-0">
            <Sliders className="h-4 w-4 text-[#9ef587]" />
            Order ID Generator
          </h2>
          <div className="inline-flex max-w-full items-center gap-2.5 rounded-xl border border-white/[0.08] bg-black/35 px-3.5 py-2">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Format Preview
            </span>
            <span className="h-3.5 w-px shrink-0 bg-white/10" aria-hidden="true" />
            <code className="truncate font-mono text-sm font-bold text-[#9ef587]" title={samplePreview}>
              {samplePreview}
            </code>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="cfg-preset">
              Preset
            </label>
            <select
              id="cfg-preset"
              className="input"
              disabled={readOnly}
              value={orderIdConfig.preset}
              onChange={(e) => applyPreset(e.target.value as OrderIdPreset)}
            >
              {PRESET_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="cfg-method">
              Generation Method
            </label>
            <select
              id="cfg-method"
              className="input"
              disabled={readOnly}
              value={orderIdConfig.method}
              onChange={(e) =>
                setOrderIdConfig({
                  ...orderIdConfig,
                  method: e.target.value as OrderIdMethod,
                })
              }
            >
              <option value="random">Random</option>
              <option value="sequential">Sequential</option>
            </select>
          </div>

          <div>
            <label className="label" htmlFor="cfg-length">
              Total Length (1–100, incl. prefix &amp; separator)
            </label>
            <input
              id="cfg-length"
              type="number"
              min={1}
              max={100}
              className="input tabular-nums"
              disabled={readOnly}
              value={orderIdConfig.length}
              onChange={(e) =>
                setOrderIdConfig({
                  ...orderIdConfig,
                  length: Number(e.target.value) || 1,
                })
              }
            />
          </div>

          <div>
            <label className="label" htmlFor="cfg-prefix">
              Prefix (max 50 chars)
            </label>
            <input
              id="cfg-prefix"
              type="text"
              maxLength={50}
              className="input font-mono"
              placeholder="e.g. EVT"
              disabled={readOnly}
              value={orderIdConfig.prefix}
              onChange={(e) =>
                setOrderIdConfig({ ...orderIdConfig, prefix: e.target.value })
              }
            />
          </div>

          <div>
            <label className="label" htmlFor="cfg-sep">
              Separator (max 3 chars)
            </label>
            <input
              id="cfg-sep"
              type="text"
              maxLength={3}
              className="input font-mono"
              placeholder="e.g. -"
              disabled={readOnly}
              value={orderIdConfig.separator}
              onChange={(e) =>
                setOrderIdConfig({ ...orderIdConfig, separator: e.target.value })
              }
            />
          </div>

          <div>
            <label className="label" htmlFor="cfg-special-chars">
              Special Character Set (only - and _, max 8)
            </label>
            <input
              id="cfg-special-chars"
              type="text"
              maxLength={8}
              className="input font-mono"
              placeholder="-_"
              disabled={readOnly || !orderIdConfig.specialCharacters}
              value={orderIdConfig.specialCharacterSet}
              onChange={(e) =>
                setOrderIdConfig({
                  ...orderIdConfig,
                  specialCharacterSet: e.target.value.replace(/[^-_]/g, ""),
                })
              }
            />
          </div>
        </div>

        <div className="border-t border-white/[0.08] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label !mb-0">Character Groups</span>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                selectedGroupCount === 0
                  ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/25"
                  : "bg-white/[0.05] text-zinc-400"
              }`}
            >
              {selectedGroupCount === 0 ? "Select at least 1" : `${selectedGroupCount} selected · min 1`}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { key: "uppercase", title: "Uppercase", sample: "A–Z" },
                { key: "lowercase", title: "Lowercase", sample: "a–z" },
                { key: "numbers", title: "Numbers", sample: "0–9" },
                { key: "specialCharacters", title: "Special", sample: "- _" },
              ] as const
            ).map((item) => {
              const active = orderIdConfig[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={readOnly}
                  aria-pressed={active}
                  onClick={() =>
                    setOrderIdConfig({
                      ...orderIdConfig,
                      [item.key]: !active,
                    })
                  }
                  className={`group flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 ${
                    active
                      ? "border-[#9ef587]/45 bg-[#9ef587]/10 text-white shadow-[0_0_0_1px_rgba(158,245,135,0.12)]"
                      : "border-white/10 bg-white/[0.025] text-zinc-300 hover:border-white/20 hover:bg-white/[0.05]"
                  } ${readOnly ? "cursor-default opacity-80" : "cursor-pointer active:scale-[0.99]"}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`inline-flex h-8 w-10 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-colors duration-200 ${
                        active
                          ? "border-[#9ef587]/40 bg-[#9ef587]/20 text-[#9ef587]"
                          : "border-white/10 bg-black/35 text-zinc-400 group-hover:text-zinc-200"
                      }`}
                    >
                      {item.sample}
                    </span>
                    <span className="truncate text-sm font-medium">{item.title}</span>
                  </div>

                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                      active
                        ? "border-[#9ef587] bg-[#9ef587] text-[#07130a] scale-100"
                        : "border-white/20 bg-black/30 text-transparent scale-95"
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Code Format Preference */}
      <div className="card p-6 space-y-4" data-tour="config-code-format">
        <div>
          <h2 className="text-base font-semibold text-white">Scan Code Format Preference</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Select whether attendee Scan ID passes render as a Barcode or QR Code for this event.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                value: "BARCODE" as const,
                title: "BARCODE",
                desc: "Code 128 barcode for Scan ID passes",
                icon: Barcode,
              },
              {
                value: "QR" as const,
                title: "QR",
                desc: "QR code for Scan ID passes",
                icon: QrCode,
              },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = codeFormat === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={readOnly}
                onClick={() => setCodeFormat(item.value)}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? "border-[#9ef587]/50 bg-[#9ef587]/10 text-white"
                    : "border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.06]"
                } disabled:cursor-default`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                      active
                        ? "border-[#9ef587]/40 bg-[#9ef587]/20 text-[#9ef587]"
                        : "border-white/10 bg-white/[0.05] text-zinc-400"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="text-xs text-zinc-400">{item.desc}</div>
                  </div>
                </div>
                {active && <Check className="h-4 w-4 text-[#9ef587]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fixed Excel Column Aliases */}
      <div className="card p-6 space-y-5" data-tour="config-aliases">
        <div>
          <h2 className="text-base font-semibold text-white">Excel Column Aliases</h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <AliasListEditor
            label="Order ID Excel Aliases"
            aliases={orderIdExcelAliases}
            onChange={setOrderIdExcelAliases}
            disabled={readOnly}
            placeholder="e.g. Registration ID, Ticket ID"
          />

          <AliasListEditor
            label="Name Excel Aliases"
            aliases={nameExcelAliases}
            onChange={setNameExcelAliases}
            disabled={readOnly}
            placeholder="e.g. Full Name, Applicant Name"
          />
        </div>
      </div>

      {canConfigure && (
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Configuration...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Event Configuration
              </>
            )}
          </button>
        </div>
      )}
    </form>
  );
}
