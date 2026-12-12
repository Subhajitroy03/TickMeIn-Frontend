import type {
  AttendeeCustomValue,
  AttendeeFieldDataType,
  AttendeeFieldDefinition,
} from "./types";

export const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{0,79}$/;

export const DATA_TYPE_LABELS: Record<AttendeeFieldDataType, string> = {
  STRING: "Text (STRING)",
  NUMBER: "Number (NUMBER)",
  EMAIL: "Email (EMAIL)",
  DATE: "Date (DATE)",
  BOOLEAN: "Yes / No (BOOLEAN)",
  SELECT: "Single Select (SELECT)",
  MULTI_SELECT: "Multi Select (MULTI_SELECT)",
};

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function suggestFieldKey(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!cleaned) return "";
  const prefixed = /^[a-z]/.test(cleaned) ? cleaned : `f_${cleaned}`;
  return prefixed.slice(0, 80);
}

export function toFormInputValue(
  field: AttendeeFieldDefinition,
  raw: AttendeeCustomValue | undefined
): string | string[] {
  const source = raw !== undefined ? raw : field.defaultValue;
  if (source === undefined || source === null) {
    return field.dataType === "MULTI_SELECT" ? [] : "";
  }
  if (field.dataType === "MULTI_SELECT") {
    return Array.isArray(source) ? source.map(String) : [];
  }
  if (field.dataType === "BOOLEAN") {
    if (source === true || source === "true") return "true";
    if (source === false || source === "false") return "false";
    return "";
  }
  return String(source);
}

export function formatCustomValuePlain(value: AttendeeCustomValue | undefined): string {
  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) return value.join("; ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export function buildValidatedCustomValues(
  fields: AttendeeFieldDefinition[],
  formValues: Record<string, string | string[]>,
  mode: "create" | "edit",
  originalValues?: Record<string, AttendeeCustomValue>
): { customValues: Record<string, AttendeeCustomValue>; errors: string[] } {
  const customValues: Record<string, AttendeeCustomValue> = {};
  const errors: string[] = [];

  for (const field of fields) {
    const raw = formValues[field.fieldKey];

    if (field.dataType === "MULTI_SELECT") {
      const selected = Array.isArray(raw) ? raw : [];
      if (selected.length === 0) {
        if (field.isRequired) {
          errors.push(`${field.fieldName} is required.`);
        } else if (
          mode === "edit" &&
          originalValues &&
          originalValues[field.fieldKey] !== undefined &&
          originalValues[field.fieldKey] !== null
        ) {
          customValues[field.fieldKey] = null;
        }
      } else {
        customValues[field.fieldKey] = selected;
      }
      continue;
    }

    const str = typeof raw === "string" ? raw.trim() : "";

    if (!str) {
      if (field.isRequired) {
        errors.push(`${field.fieldName} is required.`);
      } else if (
        mode === "edit" &&
        originalValues &&
        originalValues[field.fieldKey] !== undefined &&
        originalValues[field.fieldKey] !== null
      ) {
        customValues[field.fieldKey] = null;
      }
      continue;
    }

    switch (field.dataType) {
      case "NUMBER": {
        const num = Number(str);
        if (!Number.isFinite(num)) {
          errors.push(`${field.fieldName} must be a valid finite number.`);
        } else {
          customValues[field.fieldKey] = num;
        }
        break;
      }
      case "EMAIL": {
        if (!isValidEmail(str)) {
          errors.push(`${field.fieldName} must be a valid email address.`);
        } else {
          customValues[field.fieldKey] = str;
        }
        break;
      }
      case "DATE": {
        if (!isValidCalendarDate(str)) {
          errors.push(`${field.fieldName} must be a valid calendar date (YYYY-MM-DD).`);
        } else {
          customValues[field.fieldKey] = str;
        }
        break;
      }
      case "BOOLEAN": {
        if (str === "true") customValues[field.fieldKey] = true;
        else if (str === "false") customValues[field.fieldKey] = false;
        else errors.push(`${field.fieldName} must be Yes or No.`);
        break;
      }
      case "SELECT":
      case "STRING":
      default: {
        customValues[field.fieldKey] = str;
        break;
      }
    }
  }

  return { customValues, errors };
}
