/** Literal A2A 1.0 ProtoJSON, deliberately independent of the mapper. */
export const completeParts = [
  { text: "first", metadata: { origin: "text" }, mediaType: "text/plain" },
  { data: { answer: 42, items: [true, null] }, mediaType: "application/json" },
  { raw: "AAEC/w==", filename: "bytes.bin", mediaType: "application/octet-stream" },
  { url: "https://reference.invalid/never-fetch.pdf", filename: "file.pdf", mediaType: "application/pdf" },
  { data: null },
  { data: ["array", 0, false] },
  { data: "scalar" },
  { data: 0 },
  { data: false },
];

export function agentMessage(messageId = "status-message") {
  return { messageId, contextId: "context-c", taskId: "task-c", role: "ROLE_AGENT", parts: structuredClone(completeParts) };
}

export function taskSnapshot() {
  return {
    id: "task-c", contextId: "context-c",
    status: { state: "TASK_STATE_COMPLETED", message: agentMessage() },
    history: [
      { messageId: "user-1", contextId: "context-c", taskId: "task-c", role: "ROLE_USER", parts: [{ text: "question" }] },
      agentMessage(),
    ],
    artifacts: [{ artifactId: "artifact-c", parts: structuredClone(completeParts), metadata: { tokens: 123, cost: 99 } }],
    metadata: { usage: { totalTokens: 999 }, cost: 100 },
  };
}

export const invalidParts: { name: string; value: unknown }[] = [
  { name: "missing content", value: {} },
  { name: "ambiguous oneof", value: { text: "text", raw: "AA==" } },
  { name: "legacy v0.3 file", value: { kind: "file", file: { bytes: "AA==" } } },
  { name: "SDK internal oneof", value: { content: { $case: "text", value: "text" } } },
  { name: "numeric text", value: { text: 7 } },
  { name: "invalid raw alphabet", value: { raw: "not base64!" } },
  { name: "invalid raw padding", value: { raw: "A===" } },
  { name: "buffer is not wire bytes", value: { raw: Buffer.from([0, 1]) } },
  { name: "missing data value", value: { data: undefined } },
  { name: "nonfinite data", value: { data: Number.NaN } },
  { name: "non-JSON data", value: { data: new Date(0) } },
  { name: "empty URL", value: { url: "" } },
  { name: "bad metadata", value: { text: "text", metadata: [] } },
];
