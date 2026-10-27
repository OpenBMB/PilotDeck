export function isToolResultRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isToolResultCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export type PilotDeckToolResultImage = {
  mimeType: string;
  data: string;
  bytes?: number;
  detail?: "auto" | "low" | "high";
};

export function isToolResultImage(value: unknown): value is PilotDeckToolResultImage {
  return isToolResultRecord(value) && typeof value.mimeType === "string" && typeof value.data === "string"
    && (value.bytes === undefined || isToolResultCount(value.bytes))
    && (value.detail === undefined || value.detail === "auto" || value.detail === "low" || value.detail === "high");
}
