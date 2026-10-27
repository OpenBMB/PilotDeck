import { isPilotDeckToolErrorCode, type PilotDeckToolErrorCode } from "./errors.js";
import { isToolResultCount, isToolResultImage, isToolResultRecord, type PilotDeckToolResultImage } from "./resultFields.js";

/** Existing Gateway terminal projection, before SDK public event renaming. */
export type PilotDeckToolResultProjection = {
  type: "tool_call_finished";
  toolCallId: string;
  ok: boolean;
  resultPreview?: string;
  resultLineCount?: number;
  resultBytes?: number;
  toolName?: string;
  resultPath?: string;
  images?: PilotDeckToolResultImage[];
  errorCode?: PilotDeckToolErrorCode;
  data?: Record<string, unknown>;
};

export function isPilotDeckToolResultProjection(value: unknown): value is PilotDeckToolResultProjection {
  if (!isToolResultRecord(value) || value.type !== "tool_call_finished"
    || typeof value.toolCallId !== "string" || typeof value.ok !== "boolean") return false;
  if ((value.resultPreview !== undefined && typeof value.resultPreview !== "string")
    || (value.toolName !== undefined && typeof value.toolName !== "string")
    || (value.resultPath !== undefined && typeof value.resultPath !== "string")
    || (value.resultLineCount !== undefined && !isToolResultCount(value.resultLineCount))
    || (value.resultBytes !== undefined && !isToolResultCount(value.resultBytes))
    || (value.errorCode !== undefined && !isPilotDeckToolErrorCode(value.errorCode))
    || (value.data !== undefined && !isToolResultRecord(value.data))) return false;
  return value.images === undefined || (Array.isArray(value.images) && Array.from(value.images).every(isToolResultImage));
}

/** Validate projected fields without reconstructing or mutating a full tool result. */
export function assertPilotDeckToolResultProjection(value: unknown): asserts value is PilotDeckToolResultProjection {
  if (!isPilotDeckToolResultProjection(value)) throw new Error("Invalid tool result projection payload.");
}
