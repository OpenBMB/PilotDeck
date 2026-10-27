import { createHostModelModule } from "../llm/hostModelModule.js";
import { finalizeDefaultRequestContext } from "../../request/DefaultRequestPolicy.js";
import { createSidecarContextRequestIdentityServices, createSidecarPermissionRequestContextServices, createSidecarToolRuntimeServices, } from "./sidecarToolContext.js";
/** 将宿主模块端口装配为一次 sidecar 执行所需的协议服务。 */
export function createSidecarModuleComposition(ports) {
    const toolContext = Object.freeze({
        model: ports.auxiliaryModel,
        interaction: ports.interaction,
        planMode: ports.planMode,
        subagent: ports.subagent,
        goal: ports.goal,
        toolExecution: ports.toolRuntimeServices,
        eventEmitter: ports.eventEmitter,
        clock: ports.clock,
    });
    const runtimeContext = createSidecarToolRuntimeServices(toolContext);
    const permissionContext = createSidecarPermissionRequestContextServices(toolContext);
    const contextIdentity = createSidecarContextRequestIdentityServices(toolContext);
    return Object.freeze({
        requestPolicy: Object.freeze({ finalize: finalizeDefaultRequestContext }),
        model: createHostModelModule(ports),
        ...(ports.budget ? { budget: ports.budget } : {}),
        ...(ports.interaction?.elicitationAvailable === true || ports.interaction?.elicitation
            ? { interaction: Object.freeze({ elicitationAvailable: true }) }
            : {}),
        capability: Object.freeze({
            execution: ports.toolExecution,
            resultObserver: ports.toolResultObserver,
            runtimeContext,
        }),
        ...(ports.permission
            ? {
                permission: Object.freeze({
                    decision: ports.permission,
                    catalog: Object.freeze({ list: () => ports.toolExecution.list() }),
                    requestContext: permissionContext,
                }),
            }
            : {}),
        ...(ports.context ? { context: Object.freeze({ execution: ports.context, requestIdentity: contextIdentity }) } : {}),
        ...(ports.planMode?.planTodoManager ? {
            planTodo: Object.freeze({
                forSession: (sessionId) => ports.planMode?.planTodoManager?.forSession(sessionId),
            }),
        } : {}),
        ...(ports.lifecycle ? { lifecycle: ports.lifecycle } : {}),
        ...(ports.eventEmitter ? {
            event: Object.freeze({
                emit: ports.eventEmitter,
                ...(ports.drainEvents ? { drain: ports.drainEvents } : {}),
            }),
        } : {}),
    });
}
