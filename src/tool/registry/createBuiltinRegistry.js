import { createAgentTool } from "../builtin/agent.js";
import { createAskUserQuestionTool } from "../builtin/askUserQuestion.js";
import { createBashTool } from "../builtin/bash.js";
import { createEditFileTool } from "../builtin/editFile.js";
import { createEditNotebookTool } from "../builtin/editNotebook.js";
import { createExecuteCodeTool } from "../builtin/executeCode.js";
import { createGlobTool } from "../builtin/glob.js";
import { createGrepTool } from "../builtin/grep.js";
import { createGetCurrentTimeTool } from "../builtin/getCurrentTime.js";
import { createReadFileTool } from "../builtin/readFile.js";
import { createSendAttachmentTool } from "../builtin/sendAttachment.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../builtin/planMode.js";
import { createStructuredOutputTool } from "../builtin/structuredOutput.js";
import { createTodoWriteTool } from "../builtin/todoWrite.js";
import { createLspTool } from "../builtin/lsp.js";
import { createTaskCreateTool, createTaskListTool, createTaskOutputTool, createTaskStopTool, createTaskWaitTool, } from "../builtin/taskTools.js";
import { createWebFetchTool } from "../builtin/webFetch.js";
import { createWebSearchTool } from "../builtin/webSearch.js";
import { createReadSkillTool } from "../builtin/readSkill.js";
import { createWriteFileTool } from "../builtin/writeFile.js";
import { createGoalTools } from "../builtin/goal.js";
import { createNodeFsPort } from "../execution-world/NodeFsPort.js";
import { createNodeSubprocessPort } from "../execution-world/SubprocessPort.js";
import { createNodeShellPort } from "../execution-world/ShellPort.js";
import { createNodeExecutionWorkspacePort } from "../execution-world/NodeExecutionWorkspacePort.js";
import { createNodeCodeRuntimePort } from "../execution-world/NodeCodeRuntimePort.js";
import { createNodeExecutionTransportPort } from "../execution-world/ExecutionTransportPort.js";
import { createNodeAttachmentDeliveryPort } from "../execution-world/AttachmentDeliveryPort.js";
import { ToolRegistry } from "./ToolRegistry.js";
export function createBuiltinRegistry(options) {
    const registry = new ToolRegistry();
    const fs = options?.fs ?? createNodeFsPort();
    const subprocess = options?.subprocess ?? createNodeSubprocessPort();
    const executionWorkspace = options?.executionWorkspace ?? createNodeExecutionWorkspacePort();
    const codeRuntime = options?.codeRuntime ?? createNodeCodeRuntimePort();
    const executionTransport = options?.executionTransport ?? createNodeExecutionTransportPort();
    const attachmentDelivery = options?.attachmentDelivery ?? createNodeAttachmentDeliveryPort();
    const bashOptions = options?.bash?.shell || options?.bash?.subprocess || options?.bash?.runner
        ? options.bash
        : { ...(options?.bash ?? {}), shell: options?.shell ?? createNodeShellPort(subprocess) };
    registry.register(createGetCurrentTimeTool());
    registry.register(createReadFileTool({ fs }));
    registry.register(createSendAttachmentTool({ delivery: attachmentDelivery }));
    registry.register(createGlobTool({ fs, subprocess }));
    registry.register(createGrepTool({ fs, subprocess }));
    registry.register(createEditFileTool({ fs, subprocess }));
    registry.register(createEditNotebookTool({ fs }));
    registry.register(createWriteFileTool({ fs }));
    registry.register(createBashTool(bashOptions));
    registry.register(createExecuteCodeTool({
        webSearch: options?.webSearch !== false,
        executionWorkspace,
        codeRuntime,
        executionTransport,
        ...(options?.executeCodeSandbox ? { sandbox: options.executeCodeSandbox } : {}),
    }));
    if (options?.webSearch !== false) {
        registry.register(createWebSearchTool(options?.webSearch));
    }
    else {
        registry.markUnavailable({
            toolName: "web_search",
            code: "unavailable",
            reason: "web_search is disabled in this session.",
        }, ["WebSearch"]);
    }
    if (options?.webFetch !== false) {
        registry.register(createWebFetchTool(options?.webFetch));
    }
    else {
        registry.markUnavailable({
            toolName: "web_fetch",
            code: "unavailable",
            reason: "web_fetch is disabled in this session.",
        }, ["WebFetch"]);
    }
    if (options?.agent !== false) {
        const agentOpts = options?.agent === true || options?.agent === undefined ? undefined : options.agent;
        registry.register(createAgentTool({
            ...(agentOpts ?? {}),
            ...(options?.maxSubagentDepth !== undefined ? { maxSubagentDepth: options.maxSubagentDepth } : {}),
        }));
    }
    if (options?.backgroundTasks) {
        const runtime = options.backgroundTasks.runtime;
        registry.register(createTaskCreateTool(runtime));
        registry.register(createTaskListTool(runtime));
        registry.register(createTaskOutputTool(runtime));
        registry.register(createTaskWaitTool(runtime));
        registry.register(createTaskStopTool(runtime));
    }
    if (options?.structuredOutput !== false) {
        registry.register(createStructuredOutputTool());
    }
    if (options?.askUserQuestion !== false) {
        registry.register(createAskUserQuestionTool());
    }
    if (options?.planMode !== false) {
        registry.register(createEnterPlanModeTool());
        registry.register(createExitPlanModeTool());
    }
    registry.register(createTodoWriteTool());
    for (const tool of createGoalTools())
        registry.register(tool);
    if (options?.readSkill) {
        registry.register(createReadSkillTool(options.readSkill));
    }
    if (options?.lsp) {
        registry.register(createLspTool(options.lsp));
    }
    return registry;
}
