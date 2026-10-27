import { FunctionCallingConfigMode, } from "@google/genai";
import { flattenToolResultBlockText } from "../../protocol/toolResultContent.js";
import { messageContent } from "../../protocol/clone.js";
import { normalizeGoogleModelId } from "./modelId.js";
import { cleanSchemaForGoogle, normalizeGoogleToolSchema } from "./schema.js";
import { resolveThinkingPlan, throwIfUnsupportedThinkingPlan } from "../../thinking/registry.js";
import { formatToolResultReferenceText } from "../toolResultReferenceText.js";
export function buildGoogleRequest(request, model) {
    const tools = request.tools?.map(toGoogleFunctionDeclaration) ?? [];
    const config = {
        maxOutputTokens: request.maxOutputTokens ?? model.capabilities.maxOutputTokens,
        systemInstruction: request.systemPrompt ? { text: request.systemPrompt } : undefined,
        automaticFunctionCalling: { disable: true },
        tools: tools.length > 0 ? [{ functionDeclarations: tools }] : undefined,
        toolConfig: toGoogleToolConfig(request.toolChoice),
        thinkingConfig: toGoogleThinkingConfig(request, model),
    };
    if (request.outputSchema) {
        config.responseMimeType = "application/json";
        config.responseJsonSchema = cleanSchemaForGoogle(request.outputSchema.schema);
    }
    return {
        model: normalizeGoogleModelId(request.model),
        contents: sanitizeGoogleContents(toGoogleContents(request.messages)),
        config: compactObject(config),
    };
}
function toGoogleFunctionDeclaration(tool) {
    return {
        name: tool.name,
        description: tool.description,
        parametersJsonSchema: normalizeGoogleToolSchema(tool.inputSchema),
    };
}
function toGoogleToolConfig(toolChoice) {
    if (!toolChoice) {
        return undefined;
    }
    if (toolChoice === "auto") {
        return { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } };
    }
    if (toolChoice === "none") {
        return { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } };
    }
    if (toolChoice === "required") {
        return { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } };
    }
    return {
        functionCallingConfig: {
            mode: FunctionCallingConfigMode.ANY,
            allowedFunctionNames: [toolChoice.name],
        },
    };
}
function toGoogleThinkingConfig(request, model) {
    const thinkingPlan = resolveThinkingPlan(request.thinking, { id: "google", protocol: "google", url: "", apiKey: "", headers: {}, models: {} }, model);
    throwIfUnsupportedThinkingPlan(thinkingPlan, request);
    if (!thinkingPlan.enabled)
        return undefined;
    return {
        includeThoughts: true,
        ...(thinkingPlan.thinkingLevel ? { thinkingLevel: thinkingPlan.thinkingLevel } : {}),
    };
}
function toGoogleContents(messages) {
    const toolNamesById = collectToolCallNames(messages);
    const contents = [];
    for (const message of messages) {
        let currentRole;
        let currentParts = [];
        const flush = () => {
            if (currentRole && currentParts.length > 0) {
                contents.push({ role: currentRole, parts: currentParts });
            }
            currentRole = undefined;
            currentParts = [];
        };
        const push = (role, parts) => {
            if (parts.length === 0) {
                return;
            }
            if (currentRole !== role) {
                flush();
                currentRole = role;
            }
            currentParts.push(...parts);
        };
        for (const block of messageContent(message)) {
            const role = googleRoleForBlock(message.role, block);
            push(role, toGoogleParts(block, toolNamesById));
        }
        flush();
    }
    return contents;
}
function googleRoleForBlock(messageRole, block) {
    if (block.type === "tool_result" || block.type === "tool_result_reference") {
        return "user";
    }
    return messageRole === "assistant" ? "model" : "user";
}
function toGoogleParts(block, toolNamesById) {
    switch (block.type) {
        case "text":
            return block.text.length > 0 ? [{ text: block.text }] : [];
        case "thinking":
            return [{
                    text: block.text,
                    thought: true,
                    ...(block.signature ? { thoughtSignature: block.signature } : {}),
                }];
        case "image":
        case "pdf":
        case "audio":
            return [toGoogleMediaPart(block)];
        case "tool_call":
            return [{
                    functionCall: {
                        id: sanitizeGoogleToolCallId(block.id),
                        name: block.name,
                        args: toGoogleArgs(block.input),
                    },
                }];
        case "tool_result":
            return [toGoogleFunctionResponsePart(sanitizeGoogleToolCallId(block.toolCallId), toolNamesById.get(sanitizeGoogleToolCallId(block.toolCallId)) ?? block.toolCallId, flattenToolResultBlockText(block), block.isError, block.content)];
        case "tool_result_reference":
            return [toGoogleFunctionResponsePart(sanitizeGoogleToolCallId(block.toolCallId), toolNamesById.get(sanitizeGoogleToolCallId(block.toolCallId)) ?? block.toolCallId, formatToolResultReferenceText(block), block.isError, [])];
        case "media_reference":
            return [{ text: block.preview }];
    }
}
function toGoogleMediaPart(block) {
    if (block.source === "url") {
        return { fileData: { fileUri: block.data, mimeType: block.mimeType } };
    }
    return { inlineData: { data: block.data, mimeType: block.mimeType } };
}
function toGoogleFunctionResponsePart(id, name, output, isError, content) {
    const response = isError
        ? { error: output || "Tool execution failed." }
        : { output };
    const parts = content.flatMap(toGoogleFunctionResponseMediaPart);
    return {
        functionResponse: {
            id,
            name,
            response,
            ...(parts.length > 0 ? { parts } : {}),
        },
    };
}
function toGoogleFunctionResponseMediaPart(block) {
    if (block.type === "text") {
        return [];
    }
    if (block.source === "url") {
        return [{ fileData: { fileUri: block.data, mimeType: block.mimeType } }];
    }
    return [{ inlineData: { data: block.data, mimeType: block.mimeType } }];
}
function sanitizeGoogleContents(contents) {
    const merged = [];
    for (const content of contents) {
        if (!content.parts?.length) {
            continue;
        }
        const prev = merged.length > 0 ? merged[merged.length - 1] : undefined;
        if (prev !== undefined && prev.role === content.role) {
            prev.parts = [...(prev.parts ?? []), ...(content.parts ?? [])];
        }
        else {
            merged.push({ ...content, parts: [...content.parts] });
        }
    }
    if (merged[0]?.role === "model") {
        merged.unshift({
            role: "user",
            parts: [{ text: "Continue the conversation from the available context." }],
        });
    }
    return merged.length > 0 ? merged : [{ role: "user", parts: [{ text: "" }] }];
}
function collectToolCallNames(messages) {
    const map = new Map();
    for (const message of messages) {
        for (const block of messageContent(message)) {
            if (block.type === "tool_call") {
                map.set(sanitizeGoogleToolCallId(block.id), block.name);
            }
        }
    }
    return map;
}
function sanitizeGoogleToolCallId(id) {
    return id.trim().replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "call";
}
function toGoogleArgs(input) {
    return input && typeof input === "object" && !Array.isArray(input)
        ? input
        : { value: input };
}
function compactObject(value) {
    return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}
