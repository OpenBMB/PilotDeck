export const PLAN_MODE_REMINDER_MESSAGE = [
    "Plan mode is active.",
    "Read first using read-only tools, then write or refine plan markdown only under `.pilotdeck/plans/`.",
    "Do not make implementation changes while planning.",
    "When the plan is ready for user review, call `exit_plan_mode` with the plan file path.",
].join("\n");
/** 读取会话计划状态，不在请求准备或预算预览中提交任何状态。 */
export function planRequestAddendum(input, instructions, todos) {
    return [
        input.permissionMode === "plan" ? instructions : undefined,
        todos?.forSession(input.sessionId).buildPromptAddendum(),
    ];
}
/** 提醒仅投影到模型请求；历史不变，缓存计划由通用组装器按最终消息重建。 */
export function finalizePlanRequestContext(prepared, policy) {
    return policy.permissionMode === "plan"
        ? { ...prepared, messages: appendPlanModeReminder(prepared.messages), cacheBreakpoints: undefined }
        : prepared;
}
function appendPlanModeReminder(messages) {
    return [
        ...messages,
        {
            role: "user",
            content: [{ type: "text", text: PLAN_MODE_REMINDER_MESSAGE }],
            metadata: { synthetic: true, purpose: "plan_mode_reminder" },
        },
    ];
}
