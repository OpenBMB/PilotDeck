import { logCatch } from "../catchLogging.js";
import path from "node:path";
import type { PermissionResult, PermissionRule } from "../../permission/index.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../protocol/types.js";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
import {
  createNodeAttachmentDeliveryPort,
  type AttachmentDeliveryPort,
} from "../execution-world/AttachmentDeliveryPort.js";
import { isPathWithinRoot, resolvePilotDeckWorkspacePath } from "./filesystem/pathSafety.js";

export type SendAttachmentInput = {
  file_path: string;
  name?: string;
  mime_type?: string;
};

export type SendAttachmentOutput = {
  filePath: string;
  name: string;
  bytes: number;
  mimeType?: string;
};

export type CreateSendAttachmentToolOptions = {
  /** Execution-world provider for post-policy attachment inspection. */
  delivery?: AttachmentDeliveryPort;
};

export function createSendAttachmentTool(
  options: CreateSendAttachmentToolOptions = {},
): PilotDeckToolDefinition<SendAttachmentInput, SendAttachmentOutput> {
  const delivery = options.delivery ?? createNodeAttachmentDeliveryPort();
  return {
    name: "send_attachment",
    aliases: ["send_file"],
    title: "Send attachment",
    description:
      "Send a local file back to the user through the current host/channel when supported. "
      + "Use this when the user asks you to send, upload, return, or share an existing local file. "
      + "Do not call read_file first just to send binary files; this tool sends the file bytes as an attachment without parsing them. "
      + "Files under PILOTDECK_WORK_DIR or workspace .pilotdeck/work are internal candidates and cannot be sent directly; publish the reviewed final artifact outside the internal work directory first. "
      + "Workspace files and registered IM attachment files can be sent directly; paths outside the workspace require explicit user permission before execution.",
    kind: "filesystem",
    inputSchema: {
      type: "object",
      required: ["file_path"],
      additionalProperties: false,
      properties: {
        file_path: {
          type: "string",
          description: "Workspace-relative or absolute path to the file to send.",
        },
        name: {
          type: "string",
          description: "Optional filename to display to the recipient.",
        },
        mime_type: {
          type: "string",
          description: "Optional MIME type for the file.",
        },
      },
    },
    outputSchema: {
      type: "object",
      required: ["filePath", "name", "bytes"],
      additionalProperties: false,
      properties: {
        filePath: { type: "string" },
        name: { type: "string" },
        bytes: { type: "integer" },
        mimeType: { type: "string" },
      },
    },
    isReadOnly: () => true,
    isConcurrencySafe: () => false,
    validateInput: async (input, context) => {
      const internalRoot = await findInternalWorkRoot(input.file_path, context, delivery);
      if (internalRoot) {
        return {
          ok: false,
          issues: [{
            path: "file_path",
            code: "invalid_schema",
            message: internalAttachmentMessage(input.file_path, internalRoot),
          }],
        };
      }
      return { ok: true, input };
    },
    checkPermissions: async (input, context): Promise<PermissionResult> =>
      checkSendAttachmentPermission(input.file_path, context),
    execute: async (input, context) => {
      const internalRoot = await findInternalWorkRoot(input.file_path, context, delivery);
      if (internalRoot) {
        throw new PilotDeckToolRuntimeError(
          "invalid_tool_input",
          internalAttachmentMessage(input.file_path, internalRoot),
          { filePath: input.file_path, internalWorkRoot: internalRoot },
        );
      }
      const resolved = resolvePilotDeckWorkspacePath(input.file_path, context, {
        mustExist: true,
        allowRegisteredReadFiles: true,
        allowOutsideWorkspace: context.currentPermissionDecision?.type === "allow",
      });
      if (!resolved.ok) {
        throw new PilotDeckToolRuntimeError(resolved.error.code, resolved.error.message, resolved.error.details);
      }
      const fileStat = await delivery.stat(resolved.absolutePath);
      if (fileStat.kind !== "file") {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", `Path ${input.file_path} is not a file.`);
      }
      const name = sanitizeAttachmentName(input.name) ?? path.basename(resolved.absolutePath);
      const preparedFile = await delivery.prepareFile?.(resolved.absolutePath);
      const deliveryPath = preparedFile?.path ?? resolved.absolutePath;
      const output: SendAttachmentOutput = {
        filePath: deliveryPath,
        name,
        bytes: preparedFile?.size ?? fileStat.size,
        ...(input.mime_type ? { mimeType: input.mime_type } : {}),
      };
      return {
        content: [
          { type: "text", text: `Sending attachment: ${name}` },
          {
            type: "file",
            path: deliveryPath,
            ...(input.mime_type ? { mimeType: input.mime_type } : {}),
            description: `Attachment requested for channel delivery: ${name}`,
          },
        ],
        data: output,
        metadata: { attachmentDelivery: true },
      };
    },
  };
}

async function findInternalWorkRoot(
  inputPath: string,
  context: PilotDeckToolRuntimeContext,
  delivery: AttachmentDeliveryPort,
): Promise<string | undefined> {
  const absolutePath = path.resolve(path.isAbsolute(inputPath) ? inputPath : path.join(context.cwd, inputPath));
  const configuredWorkDir = context.env?.PILOTDECK_WORK_DIR?.trim();
  const roots = [
    path.resolve(context.cwd, ".pilotdeck", "work"),
    ...(configuredWorkDir
      ? [path.resolve(path.isAbsolute(configuredWorkDir) ? configuredWorkDir : path.join(context.cwd, configuredWorkDir))]
      : []),
  ];
  const lexicalMatch = roots.find((root) => isPathWithinRoot(absolutePath, root));
  if (lexicalMatch) return lexicalMatch;

  const realCandidate = await tryRealpath(delivery, absolutePath);
  if (!realCandidate) return undefined;
  const realRoots = await Promise.all(roots.map((root) => tryRealpath(delivery, root)));
  const realMatchIndex = realRoots.findIndex(
    (root): root is string => Boolean(root && isPathWithinRoot(realCandidate, root)),
  );
  return realMatchIndex >= 0 ? roots[realMatchIndex] : undefined;
}

async function tryRealpath(delivery: AttachmentDeliveryPort, value: string): Promise<string | undefined> {
  try {
    return await delivery.realpath(value);
  } catch (caughtError) { logCatch("warn", "tool.builtin.sendAttachment.tryRealpath.catch167", caughtError, {}, ["ENOENT", "ENOTDIR"]);
    return undefined;
  }
}

function internalAttachmentMessage(inputPath: string, internalRoot: string): string {
  return `Cannot send ${inputPath} directly because it is inside PilotDeck's internal work directory (${internalRoot}). `
    + "Internal candidates may be incomplete or unreviewed. Publish the reviewed final artifact outside PILOTDECK_WORK_DIR with the relevant skill's delivery workflow (for DOCX, use docx.sh deliver), then send the delivered path.";
}

function checkSendAttachmentPermission(inputPath: string, context: PilotDeckToolRuntimeContext): PermissionResult {
  const workspaceResolved = resolvePilotDeckWorkspacePath(inputPath, context, {
    mustExist: true,
    allowRegisteredReadFiles: true,
  });
  if (workspaceResolved.ok) {
    return { type: "passthrough" };
  }
  if (workspaceResolved.error.code !== "path_not_allowed") {
    return {
      type: "deny",
      reason: { type: "safety", message: workspaceResolved.error.message },
      message: workspaceResolved.error.message,
    };
  }

  const outsideResolved = resolvePilotDeckWorkspacePath(inputPath, context, {
    mustExist: true,
    allowOutsideWorkspace: true,
  });
  if (!outsideResolved.ok) {
    return {
      type: "deny",
      reason: { type: "safety", message: outsideResolved.error.message },
      message: outsideResolved.error.message,
    };
  }

  const rule = buildRecursiveSendAttachmentRule(outsideResolved.absolutePath);
  const reason = {
    type: "tool" as const,
    toolName: "send_attachment",
    message: "send_attachment targets a path outside the workspace.",
  };
  return {
    type: "ask",
    reason,
    request: {
      toolCallId: "",
      toolName: "send_attachment",
      inputSummary: JSON.stringify({ file_path: outsideResolved.absolutePath }),
      reason,
      options: [
        { id: "allow_once", label: "Allow once" },
        { id: "allow_session", label: "Allow this folder for this session", rules: [rule] },
        { id: "deny", label: "Deny" },
        { id: "cancel", label: "Cancel" },
      ],
      metadata: {
        externalPath: outsideResolved.absolutePath,
        allowedDirectory: path.dirname(outsideResolved.absolutePath),
        pattern: rule.pattern,
      },
    },
  };
}

function buildRecursiveSendAttachmentRule(absolutePath: string): PermissionRule {
  return {
    source: "session",
    behavior: "allow",
    toolName: "send_attachment",
    pattern: path.join(path.dirname(absolutePath), "*"),
  };
}

function sanitizeAttachmentName(name: string | undefined): string | undefined {
  const cleaned = name?.trim().replace(/[\\/\0]/g, "_");
  return cleaned && cleaned.length > 0 ? cleaned : undefined;
}
