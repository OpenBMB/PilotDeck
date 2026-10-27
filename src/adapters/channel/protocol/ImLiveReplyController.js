import { logCaughtError } from "../../../composition/catchLogging.js";
import { isVisibleFailureStatusDetail } from "../../../status/agentStatus.js";
const DEFAULT_THROTTLE_MS = 2_000;
const DEFAULT_BUFFER_THRESHOLD = 96;
const DEFAULT_INITIAL_THROTTLE_MS = 800;
const DEFAULT_INITIAL_BUFFER_THRESHOLD = 24;
const DEFAULT_TURN_TIMEOUT_MS = 600_000;
const DEFAULT_ACTIVITY_DELAY_MS = 2_500;
const DEFAULT_ACTIVITY_UPDATE_THROTTLE_MS = 10_000;
const DEFAULT_ACTIVITY_MAX_UPDATES = 6;
const DEFAULT_ACTIVITY_TTL_MS = 120_000;
const DEFAULT_CURSOR = " ▉";
const DEFAULT_ACTIVITY_ONLY_FINAL_TEXT = "处理完成，但没有可见回复。";
const DEFAULT_TIMEOUT_FINAL_TEXT = "处理超时，请重新发送或稍后重试。";
const DEFAULT_ABORT_FINAL_TEXT = "处理已中止，请重新发送或稍后重试。";
const VISIBLE_FAILURE_STATUS_EVENTS = new Set([
    "model_empty_response_exhausted",
    "max_turns_reached",
    "max_output_recovery_exhausted",
    "model_request_failed",
    "tool_call_recovery_exhausted",
    "tool_error_loop",
    "lifecycle_blocked",
    "turn_failed",
    "turn_timeout",
    "gateway_submit_failed",
    "session_busy",
    "gateway_bridge_error",
    "gateway_stream_ended_without_completion",
    "web_http_request_failed",
    "project_unavailable",
    "config_invalid",
    "gateway_unavailable",
    "channel_submit_failed",
    "subagent_failed",
    "content_filter_stop",
    "unknown_finish_reason",
]);
const WARNING_STATUS_EVENTS = new Set([
    ...VISIBLE_FAILURE_STATUS_EVENTS,
    "structured_output_completed",
    "turn_aborted",
]);
export class ImLiveReplyController {
    transport;
    throttleMs;
    bufferThreshold;
    initialThrottleMs;
    initialBufferThreshold;
    turnTimeoutMs;
    activityDelayMs;
    activityUpdateThrottleMs;
    activityMaxUpdates;
    activityTtlMs;
    cursor;
    formatToolError;
    formatError;
    formatActivity;
    activityOnlyFinalText;
    timeoutFinalText;
    abortFinalText;
    onTransportError;
    currentSegment = createSegment();
    completedSegments = [];
    textTimer;
    turnTimer;
    activityDelayTimer;
    activityUpdateTimer;
    inFlight;
    lastFlushAt = 0;
    closed = false;
    turnTimerArmed = false;
    hasVisibleFailureStatus = false;
    constructor(options) {
        this.transport = options.transport;
        this.throttleMs = options.throttleMs ?? DEFAULT_THROTTLE_MS;
        this.bufferThreshold = options.bufferThreshold ?? DEFAULT_BUFFER_THRESHOLD;
        this.initialThrottleMs = options.initialThrottleMs ?? DEFAULT_INITIAL_THROTTLE_MS;
        this.initialBufferThreshold = options.initialBufferThreshold ?? DEFAULT_INITIAL_BUFFER_THRESHOLD;
        this.turnTimeoutMs = options.turnTimeoutMs ?? DEFAULT_TURN_TIMEOUT_MS;
        this.activityDelayMs = options.activityDelayMs ?? DEFAULT_ACTIVITY_DELAY_MS;
        this.activityUpdateThrottleMs = options.activityUpdateThrottleMs ?? DEFAULT_ACTIVITY_UPDATE_THROTTLE_MS;
        this.activityMaxUpdates = options.activityMaxUpdates ?? DEFAULT_ACTIVITY_MAX_UPDATES;
        this.activityTtlMs = options.activityTtlMs ?? DEFAULT_ACTIVITY_TTL_MS;
        this.cursor = options.cursor ?? DEFAULT_CURSOR;
        this.formatToolError = options.formatToolError ?? defaultToolErrorFormatter;
        this.formatError = options.formatError ?? defaultErrorFormatter;
        this.formatActivity = options.formatActivity ?? defaultActivityFormatter;
        this.activityOnlyFinalText = options.activityOnlyFinalText ?? DEFAULT_ACTIVITY_ONLY_FINAL_TEXT;
        this.timeoutFinalText = options.timeoutFinalText ?? DEFAULT_TIMEOUT_FINAL_TEXT;
        this.abortFinalText = options.abortFinalText ?? DEFAULT_ABORT_FINAL_TEXT;
        this.onTransportError = options.onTransportError;
    }
    async handleEvent(event) {
        if (this.closed)
            return;
        this.armTurnTimer();
        switch (event.type) {
            case "turn_started":
                this.hasVisibleFailureStatus = false;
                this.armTurnTimer(true);
                this.markActivity("thinking");
                return;
            case "model_request_started":
                this.markActivity("thinking");
                return;
            case "assistant_thinking_delta":
                this.markActivity("thinking", event.text);
                return;
            case "assistant_text_delta":
                await this.append(event.text);
                return;
            case "tool_call_started":
                if (this.shouldFlushBeforeToolBoundary()) {
                    await this.flushSegment({ finalizeActivityOnly: false });
                }
                else {
                    this.clearTextTimer();
                }
                this.markActivity("tool", event.name);
                return;
            case "tool_call_finished":
                if (!event.ok) {
                    await this.append(this.formatToolError(event));
                    return;
                }
                this.markActivity("thinking");
                return;
            case "agent_status":
                this.handleAgentStatus(event);
                return;
            case "elicitation_request":
                await this.pauseActivity();
                return;
            case "error":
                if (this.hasVisibleFailureStatus) {
                    return;
                }
                await this.append(this.formatError(event));
                return;
            default:
                return;
        }
    }
    async markTimedOut() {
        await this.finalizeWithTerminalText(this.timeoutFinalText);
    }
    async markAborted() {
        await this.finalizeWithTerminalText(this.abortFinalText);
    }
    async flushFinal() {
        if (this.closed)
            return;
        this.clearTurnTimer();
        await this.flushSegment({ finalizeActivityOnly: true });
        this.closed = true;
        await this.stopNativeActivity();
    }
    async flushSegment(options = {}) {
        const finalizeActivityOnly = options.finalizeActivityOnly ?? true;
        this.clearTextTimer();
        this.clearActivityTimers();
        await this.flushCurrent({ final: true, force: true, finalizeActivityOnly });
        if (this.currentSegment.text.trim()
            || this.currentSegment.lastVisibleFinalText.trim()
            || (finalizeActivityOnly && this.currentSegment.lastVisibleText.trim())) {
            this.completedSegments.push(this.currentSegment);
            this.currentSegment = createSegment();
        }
    }
    async pauseActivity() {
        this.clearActivityTimers();
        await this.stopNativeActivity();
    }
    async resumeActivity(kind = "thinking", options = {}) {
        if (this.closed)
            return;
        this.clearActivityTimers();
        const segment = this.currentSegment;
        segment.activityKind = kind;
        segment.activityStartedAt = Date.now();
        segment.activityArmed = true;
        segment.activityUpdates = 0;
        if (options.immediate === true) {
            await this.flushActivity({ force: true });
            return;
        }
        this.scheduleActivityDelay();
    }
    async clear() {
        this.clearTextTimer();
        this.clearTurnTimer();
        this.clearActivityTimers();
        await this.waitForInFlight();
        const segments = [...this.completedSegments, this.currentSegment];
        for (const segment of segments) {
            if (!segment.handle)
                continue;
            try {
                if (this.transport.clear) {
                    await this.transport.clear(segment.handle);
                }
                else if (this.transport.delete) {
                    await this.transport.delete(segment.handle);
                }
            }
            catch (error) {
                this.reportTransportError(error, this.transport.clear ? "clear" : "delete");
            }
        }
        await this.stopNativeActivity();
        this.currentSegment = createSegment();
        this.completedSegments.length = 0;
        this.closed = true;
    }
    handleAgentStatus(event) {
        const isVisibleFailure = event.detail?.visible !== false
            && (VISIBLE_FAILURE_STATUS_EVENTS.has(event.event) || isVisibleFailureStatusDetail(event.detail));
        if (isVisibleFailure) {
            this.hasVisibleFailureStatus = true;
        }
        if (event.event === "model_empty_response_exhausted") {
            const detailMessage = typeof event.detail?.message === "string" ? event.detail.message : undefined;
            void this.append(`\n⚠️ ${detailMessage ?? "The model returned empty content repeatedly, so this turn has stopped. Try again later or increase max output tokens."}\n`);
            return;
        }
        if (event.event === "max_turns_reached") {
            const detailMessage = typeof event.detail?.message === "string" ? event.detail.message : undefined;
            void this.append(`\n⚠️ ${detailMessage ?? "Reached the maximum number of turns, so this turn has stopped. Increase maxTurns or split the task into smaller steps and try again."}\n`);
            return;
        }
        if (WARNING_STATUS_EVENTS.has(event.event) || isVisibleFailureStatusDetail(event.detail)) {
            const detailMessage = typeof event.detail?.message === "string" ? event.detail.message : undefined;
            if (detailMessage) {
                void this.append(`\n⚠️ ${detailMessage}\n`);
            }
            return;
        }
        if (event.event === "subagent_completed") {
            this.markActivity("thinking");
            return;
        }
        if (event.event.startsWith("subagent_")) {
            const detail = typeof event.detail?.subagentType === "string" ? event.detail.subagentType : undefined;
            this.markActivity("subagent", detail);
        }
    }
    async append(text) {
        if (!text)
            return;
        if (this.transport.edit) {
            this.clearActivityTimers();
            await this.stopNativeActivity();
        }
        const liveTextLimit = this.liveTextLimit();
        if (liveTextLimit) {
            let rest = text;
            while (rest) {
                const available = liveTextLimit - this.currentSegment.text.length;
                if (available <= 0) {
                    await this.flushSegment();
                    continue;
                }
                const piece = rest.length > available ? rest.slice(0, available) : rest;
                await this.appendToCurrentSegment(piece);
                rest = rest.slice(piece.length);
                if (rest) {
                    await this.flushSegment();
                }
            }
            return;
        }
        await this.appendToCurrentSegment(text);
    }
    async appendToCurrentSegment(text) {
        if (!text)
            return;
        const segment = this.currentSegment;
        segment.text += text;
        segment.firstTextAt ??= Date.now();
        if (!this.canSendNonFinalText(segment)) {
            return;
        }
        if (!this.hasVisibleReplyText(segment)) {
            if (segment.text.length >= this.initialBufferThreshold) {
                await this.flushCurrent({ final: false, force: true, finalizeActivityOnly: false });
                return;
            }
            this.scheduleInitialTextFlush(segment);
            return;
        }
        const pendingChars = Math.max(0, segment.text.length - segment.lastVisibleFinalText.length);
        if (pendingChars >= this.bufferThreshold) {
            await this.flushCurrent({ final: false, force: true, finalizeActivityOnly: false });
            return;
        }
        this.scheduleTextFlush(this.throttleMs);
    }
    canSendNonFinalText(segment) {
        return Boolean(this.transport.edit) && !segment.editDisabled;
    }
    hasVisibleReplyText(segment) {
        return segment.lastVisibleFinalText.length > 0;
    }
    liveTextLimit() {
        if (!this.transport.edit)
            return undefined;
        const max = this.transport.maxMessageLength;
        if (!max)
            return undefined;
        return Math.max(1, max - this.cursor.length);
    }
    scheduleInitialTextFlush(segment) {
        const startedAt = segment.firstTextAt ?? Date.now();
        const delay = Math.max(0, this.initialThrottleMs - (Date.now() - startedAt));
        this.scheduleTextFlush(delay);
    }
    scheduleTextFlush(delayMs) {
        if (this.textTimer || this.closed)
            return;
        this.textTimer = setTimeout(() => {
            this.textTimer = undefined;
            void this.flushCurrent({ final: false, force: false, finalizeActivityOnly: false });
        }, delayMs);
        this.textTimer.unref?.();
    }
    armTurnTimer(force = false) {
        if (this.closed || this.turnTimeoutMs <= 0)
            return;
        if (this.turnTimerArmed && !force)
            return;
        this.clearTurnTimer();
        this.turnTimerArmed = true;
        this.turnTimer = setTimeout(() => {
            this.turnTimer = undefined;
            void this.markTimedOut();
        }, this.turnTimeoutMs);
        this.turnTimer.unref?.();
    }
    markActivity(kind, detail) {
        if (!this.canUseActivity())
            return;
        const segment = this.currentSegment;
        if (segment.activityDisabled || this.shouldSuppressActivityForText(segment))
            return;
        const kindChanged = segment.activityKind !== kind;
        if (kindChanged || !segment.activityArmed) {
            this.clearActivityTimers();
            segment.activityKind = kind;
            segment.activityStartedAt = Date.now();
            segment.activityArmed = true;
            segment.activityUpdates = 0;
        }
        if (detail?.trim()) {
            segment.activityDetail = detail.trim().slice(0, 160);
        }
        if (segment.activityVisible && !kindChanged) {
            this.scheduleActivityUpdate();
            return;
        }
        this.scheduleActivityDelay();
    }
    canUseActivity() {
        return Boolean(this.transport.pulseActivity || this.transport.edit);
    }
    scheduleActivityDelay() {
        if (this.closed || this.activityDelayTimer || !this.canUseActivity())
            return;
        const segment = this.currentSegment;
        if (segment.activityDisabled || this.shouldSuppressActivityForText(segment))
            return;
        if (this.activityDelayMs < 0)
            return;
        this.activityDelayTimer = setTimeout(() => {
            this.activityDelayTimer = undefined;
            void this.flushActivity({ force: true });
        }, this.activityDelayMs);
        this.activityDelayTimer.unref?.();
    }
    scheduleActivityUpdate() {
        if (this.closed || this.activityUpdateTimer || !this.canUseActivity())
            return;
        const segment = this.currentSegment;
        if (segment.activityDisabled
            || !segment.activityVisible
            || this.shouldSuppressActivityForText(segment)
            || segment.activityUpdates >= this.activityMaxUpdates) {
            return;
        }
        const elapsedMs = Date.now() - segment.activityStartedAt;
        if (elapsedMs >= this.activityTtlMs)
            return;
        this.activityUpdateTimer = setTimeout(() => {
            this.activityUpdateTimer = undefined;
            void this.flushActivity({ force: false });
        }, this.activityUpdateThrottleMs);
        this.activityUpdateTimer.unref?.();
    }
    async flushActivity(params) {
        await this.runExclusive(() => this.flushActivityNow(params));
    }
    async flushActivityNow(params) {
        const segment = this.currentSegment;
        if (this.closed
            || !this.canUseActivity()
            || segment.activityDisabled
            || this.shouldSuppressActivityForText(segment)
            || segment.activityUpdates >= this.activityMaxUpdates) {
            return;
        }
        const elapsedMs = Math.max(0, Date.now() - segment.activityStartedAt);
        if (elapsedMs >= this.activityTtlMs)
            return;
        const activityBase = {
            kind: segment.activityKind,
            elapsedMs,
            updateCount: segment.activityUpdates + 1,
        };
        const activity = {
            ...activityBase,
            ...(segment.activityDetail ? { detail: segment.activityDetail } : {}),
            text: this.formatActivity(activityBase),
        };
        if (this.transport.pulseActivity) {
            try {
                const ok = await this.transport.pulseActivity(activity);
                if (ok === false) {
                    segment.activityDisabled = true;
                    return;
                }
                segment.activityVisible = true;
                segment.activityUpdates += 1;
                this.scheduleActivityUpdate();
            }
            catch (error) {
                this.reportTransportError(error, "activity");
                segment.activityDisabled = true;
            }
            return;
        }
        if (!this.transport.edit)
            return;
        const formatted = this.formatForTransport(`${activity.text}${this.cursor}`);
        if (!params.force && formatted === segment.lastVisibleText) {
            segment.activityUpdates += 1;
            this.scheduleActivityUpdate();
            return;
        }
        if (segment.handle) {
            try {
                const ok = await this.transport.edit(segment.handle, formatted);
                if (ok === false) {
                    segment.activityDisabled = true;
                    segment.editDisabled = true;
                    segment.fallbackPrefix = "";
                    return;
                }
                segment.lastVisibleText = formatted;
                segment.activityVisible = true;
                segment.activityUpdates += 1;
                this.scheduleActivityUpdate();
            }
            catch (error) {
                this.reportTransportError(error, "edit");
                segment.activityDisabled = true;
                segment.editDisabled = true;
                segment.fallbackPrefix = "";
            }
            return;
        }
        try {
            const handle = await this.transport.send(formatted);
            if (handle === false || handle === undefined) {
                segment.activityDisabled = true;
                if (handle === undefined) {
                    segment.editDisabled = true;
                }
                return;
            }
            segment.handle = handle;
            segment.lastVisibleText = formatted;
            segment.activityVisible = true;
            segment.activityUpdates += 1;
            this.scheduleActivityUpdate();
        }
        catch (error) {
            this.reportTransportError(error, "send");
            segment.activityDisabled = true;
        }
    }
    async flushCurrent(params) {
        this.clearTextTimer();
        await this.runExclusive(() => this.flushCurrentNow(params));
    }
    async finalizeWithTerminalText(text) {
        if (this.closed)
            return;
        this.clearTextTimer();
        this.clearTurnTimer();
        this.clearActivityTimers();
        await this.stopNativeActivity();
        await this.waitForInFlight();
        await this.runExclusive(() => this.finalizeWithTerminalTextNow(text));
        this.closed = true;
    }
    async runExclusive(fn) {
        while (this.inFlight) {
            await this.inFlight;
        }
        const current = fn().finally(() => {
            if (this.inFlight === current) {
                this.inFlight = undefined;
            }
        });
        this.inFlight = current;
        await current;
    }
    async waitForInFlight() {
        while (this.inFlight) {
            await this.inFlight;
        }
    }
    async flushCurrentNow(params) {
        const segment = this.currentSegment;
        const finalText = segment.text;
        const hasText = finalText.trim().length > 0;
        if (!hasText) {
            if (params.final && params.finalizeActivityOnly && segment.activityVisible) {
                await this.finalizeActivityOnly(segment);
            }
            return;
        }
        if (!params.final && !this.canSendNonFinalText(segment)) {
            return;
        }
        if (params.final && !this.transport.edit && !segment.handle) {
            await this.sendFinalChunks(segment, finalText);
            segment.final = true;
            return;
        }
        if (segment.editDisabled) {
            if (params.final) {
                await this.sendFallbackContinuation(segment, finalText);
                segment.final = true;
            }
            return;
        }
        const visibleText = params.final ? finalText : `${finalText}${this.cursor}`;
        const formatted = this.formatForTransport(visibleText);
        if (!params.force && formatted === segment.lastVisibleText) {
            return;
        }
        if (segment.handle && this.transport.edit) {
            try {
                const ok = await this.transport.edit(segment.handle, formatted);
                if (ok === false) {
                    await this.enterFallbackMode(segment);
                    if (params.final) {
                        await this.sendFallbackContinuation(segment, finalText);
                        segment.final = true;
                    }
                    return;
                }
                segment.activityVisible = false;
                segment.lastVisibleText = formatted;
                segment.lastVisibleFinalText = finalText;
                segment.final = params.final;
                this.lastFlushAt = Date.now();
                return;
            }
            catch (error) {
                this.reportTransportError(error, "edit");
                await this.enterFallbackMode(segment);
                if (params.final) {
                    await this.sendFallbackContinuation(segment, finalText);
                    segment.final = true;
                }
                return;
            }
        }
        if (segment.handle && !this.transport.edit) {
            segment.editDisabled = true;
            segment.fallbackPrefix = segment.lastVisibleFinalText;
            if (params.final) {
                await this.sendFallbackContinuation(segment, finalText);
                segment.final = true;
            }
            return;
        }
        try {
            const handle = await this.transport.send(formatted);
            if (handle === false) {
                segment.editDisabled = true;
                segment.fallbackPrefix = "";
                if (params.final) {
                    await this.sendFallbackContinuation(segment, finalText);
                    segment.final = true;
                }
                return;
            }
            segment.handle = handle;
            segment.activityVisible = false;
            segment.lastVisibleText = formatted;
            segment.lastVisibleFinalText = finalText;
            segment.final = params.final;
            if (handle === undefined || !this.transport.edit) {
                segment.editDisabled = true;
                segment.fallbackPrefix = finalText;
            }
            this.lastFlushAt = Date.now();
        }
        catch (error) {
            this.reportTransportError(error, "send");
            segment.editDisabled = true;
            segment.fallbackPrefix = "";
            if (params.final) {
                await this.sendFallbackContinuation(segment, finalText);
                segment.final = true;
            }
        }
    }
    async finalizeActivityOnly(segment) {
        await this.stopNativeActivity();
        const formatted = this.formatForTransport(this.activityOnlyFinalText);
        if (!segment.handle || !this.transport.edit || segment.editDisabled) {
            if (!this.transport.edit && segment.activityVisible) {
                try {
                    const handle = await this.transport.send(formatted);
                    if (handle !== false) {
                        segment.handle = handle === undefined ? segment.handle : handle;
                        segment.lastVisibleText = formatted;
                        segment.lastVisibleFinalText = formatted;
                        segment.final = true;
                        this.lastFlushAt = Date.now();
                    }
                }
                catch (error) {
                    this.reportTransportError(error, "send");
                }
            }
            return;
        }
        try {
            const ok = await this.transport.edit(segment.handle, formatted);
            if (ok === false) {
                segment.editDisabled = true;
                return;
            }
            segment.activityVisible = false;
            segment.lastVisibleText = formatted;
            segment.lastVisibleFinalText = formatted;
            segment.final = true;
            this.lastFlushAt = Date.now();
        }
        catch (error) {
            this.reportTransportError(error, "edit");
            segment.editDisabled = true;
        }
    }
    async finalizeWithTerminalTextNow(text) {
        const segment = this.currentSegment;
        const formatted = this.formatForTransport(text);
        segment.text = "";
        segment.activityVisible = false;
        segment.lastVisibleFinalText = formatted;
        segment.final = true;
        if (segment.handle && this.transport.edit && !segment.editDisabled) {
            try {
                const ok = await this.transport.edit(segment.handle, formatted);
                if (ok !== false) {
                    segment.lastVisibleText = formatted;
                    this.lastFlushAt = Date.now();
                    return;
                }
            }
            catch (error) {
                this.reportTransportError(error, "edit");
            }
            segment.editDisabled = true;
        }
        if (!segment.handle || !segment.lastVisibleText.trim() || this.transport.edit) {
            try {
                const handle = await this.transport.send(formatted);
                if (handle !== false) {
                    segment.handle = handle === undefined ? segment.handle : handle;
                    segment.lastVisibleText = formatted;
                    this.lastFlushAt = Date.now();
                }
            }
            catch (error) {
                this.reportTransportError(error, "send");
            }
        }
    }
    async enterFallbackMode(segment) {
        if (segment.editDisabled)
            return;
        segment.editDisabled = true;
        segment.fallbackPrefix = segment.lastVisibleFinalText;
        await this.stripCursorBestEffort(segment);
    }
    async stripCursorBestEffort(segment) {
        if (!segment.handle || !this.transport.edit || !this.cursor)
            return;
        if (!segment.lastVisibleText.endsWith(this.cursor))
            return;
        const clean = segment.lastVisibleText.slice(0, -this.cursor.length);
        try {
            const ok = await this.transport.edit(segment.handle, clean);
            if (ok !== false) {
                segment.lastVisibleText = clean;
            }
        }
        catch (error) {
            this.reportTransportError(error, "edit");
        }
    }
    async sendFallbackContinuation(segment, finalText) {
        const continuation = continuationText(finalText, segment.fallbackPrefix);
        if (!continuation.trim()) {
            segment.lastVisibleFinalText = finalText;
            return;
        }
        for (const chunk of this.splitForTransport(continuation)) {
            try {
                const handle = await this.transport.send(chunk);
                if (handle === false) {
                    return;
                }
                segment.handle = handle;
                segment.activityVisible = false;
                segment.lastVisibleText = chunk;
                segment.lastVisibleFinalText = finalText;
                if (handle !== undefined && this.transport.edit) {
                    segment.editDisabled = false;
                    segment.fallbackPrefix = finalText;
                }
            }
            catch (error) {
                this.reportTransportError(error, "send");
                return;
            }
        }
        segment.fallbackPrefix = finalText;
    }
    shouldFlushBeforeToolBoundary() {
        const segment = this.currentSegment;
        return Boolean(this.transport.edit || segment.handle || this.hasVisibleReplyText(segment));
    }
    shouldSuppressActivityForText(segment) {
        if (!this.transport.edit && this.transport.pulseActivity) {
            return false;
        }
        return Boolean(segment.text.trim() || this.hasVisibleReplyText(segment));
    }
    async sendFinalChunks(segment, finalText) {
        for (const chunk of this.splitForTransport(finalText)) {
            try {
                const handle = await this.transport.send(chunk);
                if (handle === false) {
                    return;
                }
                segment.handle = handle === undefined ? segment.handle : handle;
                segment.activityVisible = false;
                segment.lastVisibleText = chunk;
                segment.lastVisibleFinalText = finalText;
                this.lastFlushAt = Date.now();
            }
            catch (error) {
                this.reportTransportError(error, "send");
                return;
            }
        }
    }
    formatForTransport(text) {
        const formatted = this.transport.formatText ? this.transport.formatText(text) : text;
        const max = this.transport.maxMessageLength;
        if (!max || formatted.length <= max) {
            return formatted;
        }
        return formatted.slice(0, max);
    }
    splitForTransport(text) {
        const formatted = this.transport.formatText ? this.transport.formatText(text) : text;
        const max = this.transport.maxMessageLength;
        if (!max || formatted.length <= max) {
            return [formatted];
        }
        const chunks = [];
        let rest = formatted;
        while (rest.length > max) {
            let split = rest.lastIndexOf("\n", max);
            if (split < max / 2)
                split = rest.lastIndexOf(" ", max);
            if (split < max / 2)
                split = max;
            chunks.push(rest.slice(0, split));
            rest = rest.slice(split).replace(/^\n+/, "");
        }
        if (rest)
            chunks.push(rest);
        return chunks;
    }
    clearTextTimer() {
        if (!this.textTimer)
            return;
        clearTimeout(this.textTimer);
        this.textTimer = undefined;
    }
    clearTurnTimer() {
        if (this.turnTimer) {
            clearTimeout(this.turnTimer);
            this.turnTimer = undefined;
        }
        this.turnTimerArmed = false;
    }
    clearActivityTimers() {
        if (this.activityDelayTimer) {
            clearTimeout(this.activityDelayTimer);
            this.activityDelayTimer = undefined;
        }
        if (this.activityUpdateTimer) {
            clearTimeout(this.activityUpdateTimer);
            this.activityUpdateTimer = undefined;
        }
    }
    async stopNativeActivity() {
        if (!this.transport.stopActivity)
            return;
        try {
            await this.transport.stopActivity();
        }
        catch (error) {
            this.reportTransportError(error, "stopActivity");
        }
    }
    reportTransportError(error, phase) {
        logCaughtError(`channel.liveReply.${phase}`, error);
        this.onTransportError?.(error, phase);
    }
}
function createSegment() {
    return {
        text: "",
        lastVisibleText: "",
        lastVisibleFinalText: "",
        editDisabled: false,
        fallbackPrefix: "",
        final: false,
        activityKind: "thinking",
        activityStartedAt: Date.now(),
        activityArmed: false,
        activityUpdates: 0,
        activityVisible: false,
        activityDisabled: false,
    };
}
function continuationText(finalText, visiblePrefix) {
    if (!visiblePrefix)
        return finalText;
    if (!finalText.startsWith(visiblePrefix))
        return finalText;
    return finalText.slice(visiblePrefix.length).replace(/^\s+/, "");
}
function defaultToolErrorFormatter(event) {
    const name = event.toolName ?? event.toolCallId;
    return `\n⚠️ ${name} 执行失败\n`;
}
function defaultErrorFormatter(event) {
    const provider = event.providerError;
    const providerLines = provider
        ? [
            "",
            "Provider error:",
            provider.provider ? `- provider: ${provider.provider}` : undefined,
            provider.status !== undefined ? `- status: ${provider.status}` : undefined,
            provider.code ? `- code: ${provider.code}` : undefined,
            provider.message ? `- message: ${provider.message}` : undefined,
            provider.raw ? `- raw: ${provider.raw}` : undefined,
        ].filter((line) => line !== undefined).join("\n")
        : "";
    return `\n❌ ${event.message}${providerLines}\n`;
}
function defaultActivityFormatter(activity) {
    const base = activity.kind === "tool"
        ? "正在执行工具…"
        : activity.kind === "subagent"
            ? "正在处理子任务…"
            : "正在思考…";
    if (activity.elapsedMs < DEFAULT_ACTIVITY_UPDATE_THROTTLE_MS) {
        return base;
    }
    return `${base}（${Math.round(activity.elapsedMs / 1000)}s）`;
}
