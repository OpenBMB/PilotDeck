// The chat trace and Pico use the same fields. Only the presentation-safe
// subset may leave the session stream for a desktop progress notification.
export function toolSubject(input, kind) {
    switch (kind) {
        case 'file': {
            const path = input.file_path || input.path || input.image_path || input.file || input.filepath;
            return typeof path === 'string' ? path.split(/[\\/]/).pop() : '';
        }
        case 'skill': return input.skillName || input.skill_name || input.name;
        case 'search': return input.query || input.pattern;
        case 'page': return input.url;
    }
}

const tools = new Map(Object.entries({
    web_search: 'searching', websearch: 'searching', web_fetch: 'browsing', webfetch: 'browsing',
    read: 'reading', read_file: 'reading', read_skill: 'skill', skill_view: 'skill',
    grep: 'finding', glob: 'finding', edit: 'editing', edit_file: 'editing', edit_notebook: 'editing',
    applypatch: 'editing', apply_patch: 'editing', write: 'writing', write_file: 'writing', bash: 'executing', execute_code: 'executing',
    todowrite: 'planning', todoread: 'planning', todo_write: 'planning', todo_read: 'planning',
    task: 'delegating', agent: 'delegating', generate_image: 'image', edit_image: 'image', generate_video: 'video',
}));

function toolPhase(name) {
    const key = String(name).toLowerCase();
    if (/(?:^|__)browser_(?:navigate|open)$/.test(key)) return 'opening';
    if (/(?:^|__)(?:browser|computer)_/.test(key)) return 'interacting';
    return tools.get(key) || 'tool';
}

function safeTarget(phase, input) {
    if (!input || typeof input !== 'object') return;
    if (phase === 'browsing' || phase === 'opening') {
        const url = toolSubject(input, 'page');
        if (typeof url !== 'string') return;
        try {
            const parsed = new URL(url);
            if (['https:', 'http:'].includes(parsed.protocol)) return parsed.hostname.slice(0, 80);
        } catch { /* Incomplete URL preview. */ }
        return;
    }
    const kind = phase === 'searching' ? 'search' : phase === 'skill' ? 'skill'
        : ['reading', 'editing', 'writing'].includes(phase) ? 'file' : null;
    if (!kind) return;
    const raw = toolSubject(input, kind);
    if (typeof raw !== 'string') return;
    // Drop credential-like queries, paths, links, control marks and opaque tokens.
    if (/(?:https?:|file:|[\\/?#]|bearer\s|(?:key|token|secret|password|密码|密钥)\s*[:=]|[\w-]{32,}|sk-[\w-]{8,})/i.test(raw)) return;
    const text = raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
    return text && Array.from(text).slice(0, 64).join('');
}

export function isProgressFrame(frame) {
    return ['thinking', 'stream_delta', 'stream_end', 'tool_use', 'tool_result'].includes(frame.kind)
        || (frame.kind === 'agent_activity' && frame.phase === 'file_input')
        || (frame.kind === 'status' && (frame.retryProgress || ['compacting', 'model_request_started'].includes(frame.text)));
}

// One tracker per active run. Never retain a frame, output, thought text or
// raw input. Simultaneous tools are matched by ID, even out of finish order.
export function createProgressTracker(startedAt = Date.now()) {
    const pending = new Map();
    let current = { phase: 'starting', startedAt, updatedAt: startedAt };
    return (frame) => {
        const now = Math.max(startedAt, Date.now());
        let { phase, target, outcome, durationMs, checklist } = current;
        if (frame.kind === 'tool_result') {
            if (!frame.isError && frame.checklist !== undefined) {
                const { done, total } = frame.checklist ?? {};
                if (frame.checklist === null) checklist = undefined;
                else if (Number.isSafeInteger(done) && Number.isSafeInteger(total) && done >= 0 && total > 0 && done <= total) {
                    checklist = { done, total };
                }
            }
            const tool = pending.get(frame.toolId);
            if (tool) {
                pending.delete(frame.toolId);
                const active = Array.from(pending.values()).at(-1);
                ({ phase, target } = active || tool);
                outcome = active ? undefined : frame.isError ? 'failed' : 'done';
                durationMs = undefined;
            }
        } else if (frame.kind === 'agent_activity' && frame.phase === 'file_input') {
            // Streaming arguments are provisional. A discarded draft never
            // emits a tool_result, so only tool_use belongs in pending.
            if (frame.state === 'running') {
                phase = toolPhase(frame.toolName) === 'editing' ? 'editing' : 'writing';
                target = safeTarget(phase, { path: frame.fileInputProgress?.filePath });
            } else {
                ({ phase, target } = Array.from(pending.values()).at(-1) || { phase: 'analyzing' });
            }
            outcome = durationMs = undefined;
        } else if (frame.kind === 'tool_use') {
            phase = toolPhase(frame.toolName);
            target = safeTarget(phase, frame.toolInput);
            outcome = durationMs = undefined;
            if (frame.toolId) pending.set(frame.toolId, { phase, target });
        } else if (frame.kind === 'thinking' || (frame.kind === 'stream_end' && phase === 'thinking')) {
            if (frame.isFinal || frame.kind === 'stream_end') {
                if (phase !== 'thinking' || outcome) return current;
                outcome = 'done';
                durationMs = Math.max(0, now - current.updatedAt);
            } else {
                phase = 'thinking';
                target = outcome = durationMs = undefined;
            }
        } else if (frame.kind === 'stream_delta' || (frame.kind === 'status' && isProgressFrame(frame))) {
            phase = frame.kind === 'stream_delta' ? 'replying' : frame.retryProgress ? 'retrying'
                : frame.text === 'compacting' ? 'compacting' : 'analyzing';
            target = outcome = durationMs = undefined;
        }
        if (phase === current.phase && target === current.target && outcome === current.outcome &&
            current.checklist?.total === checklist?.total && current.checklist?.done === checklist?.done) return current;
        current = { phase, startedAt, updatedAt: now, ...(target ? { target } : {}),
            ...(outcome ? { outcome } : {}), ...(durationMs !== undefined ? { durationMs } : {}),
            ...(checklist ? { checklist } : {}) };
        return current;
    };
}
