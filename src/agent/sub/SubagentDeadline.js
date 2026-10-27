export function earliestSubagentDeadline(...deadlines) {
    let earliest;
    for (const deadline of deadlines) {
        if (deadline === undefined)
            continue;
        if (typeof deadline !== "string"
            || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(deadline)
            || !Number.isFinite(Date.parse(deadline))) {
            throw new TypeError("Subagent operationDeadline must be a valid absolute date string.");
        }
        if (earliest === undefined || Date.parse(deadline) < Date.parse(earliest))
            earliest = deadline;
    }
    return earliest;
}
export function subagentTimeoutDeadline(timeoutMs, now = Date.now()) {
    if (timeoutMs === undefined)
        return undefined;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 0 || !Number.isFinite(now + timeoutMs)
        || Math.abs(now + timeoutMs) > 8_640_000_000_000_000) {
        throw new TypeError("Subagent timeoutMs must be a non-negative safe integer within the date range.");
    }
    return new Date(now + timeoutMs).toISOString();
}
export function assertSubagentDeadline(deadline) {
    if (deadline !== undefined && Date.parse(deadline) <= Date.now()) {
        throw new Error("Subagent operation deadline exceeded.");
    }
}
/** Owns only this operation's timer/listener; child resources stay with their existing owner. */
export function subagentDeadlineAbort(parent, deadline, onDeadline) {
    earliestSubagentDeadline(deadline);
    const controller = new AbortController();
    let timer;
    let timedOut = false;
    const forward = () => controller.abort(parent?.reason ?? "subagent_parent_aborted");
    if (parent?.aborted)
        forward();
    else
        parent?.addEventListener("abort", forward, { once: true });
    const schedule = () => {
        if (deadline === undefined)
            return;
        const remaining = Date.parse(deadline) - Date.now();
        if (remaining <= 0) {
            timedOut = true;
            controller.abort("subagent_deadline_exceeded");
            onDeadline?.();
            return;
        }
        timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    };
    schedule();
    return { signal: controller.signal, timedOut: () => timedOut,
        dispose() { clearTimeout(timer); parent?.removeEventListener("abort", forward); } };
}
