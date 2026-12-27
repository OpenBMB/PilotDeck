import type { Point, Rectangle } from 'electron';
import type { CompanionActivity, CompanionPanel, CompanionProgress } from '../../../ui/shared/companion';

export type CompanionPreferences = { enabled: boolean; mini: boolean; privateMode?: boolean; position?: Point };

export function preferences(raw: unknown): CompanionPreferences {
  const value = raw as Partial<CompanionPreferences> | null;
  const pos = value?.position;
  return {
    enabled: value?.enabled === true,
    mini: value?.mini === true,
    ...(value?.privateMode === true ? { privateMode: true } : {}),
    ...(pos && Number.isSafeInteger(pos.x) && Number.isSafeInteger(pos.y) ? { position: { x: pos.x, y: pos.y } } : {}),
  };
}

// Store the center of the bottom edge in DIP. Opening the wider activity panel
// should never overwrite the position chosen by dragging the bird.
export function companionBounds(area: Rectangle, point: Point | undefined, panel: CompanionPanel, mini: boolean, detail = false): Rectangle {
  const width = Math.min(area.width, panel === 'home' ? detail && !mini ? 264 : 176 : 320);
  const height = Math.min(area.height, panel === 'home' ? mini ? 54 : detail ? 260 : 212 : panel === 'compose' ? 194 : 304);
  const x = (point?.x ?? area.x + area.width - 112) - Math.round(width / 2);
  const y = point ? point.y - height : area.y + area.height - height - 24;
  return {
    x: Math.max(area.x, Math.min(area.x + area.width - width, x)),
    y: Math.max(area.y, Math.min(area.y + area.height - height, y)),
    width, height,
  };
}

const phases = new Set<CompanionProgress['phase']>([
  'starting', 'analyzing', 'searching', 'browsing', 'reading', 'finding', 'editing', 'writing',
  'executing', 'planning', 'delegating', 'compacting', 'retrying', 'image', 'video', 'tool',
  'thinking', 'replying', 'skill', 'opening', 'interacting',
]);

function normalizeProgress(raw?: CompanionProgress): CompanionProgress | undefined {
  if (!raw || !phases.has(raw.phase) || !Number.isSafeInteger(raw.startedAt) || raw.startedAt <= 0 ||
      !Number.isSafeInteger(raw.updatedAt) || raw.updatedAt < raw.startedAt) return;
  const { phase, startedAt, updatedAt, checklist } = raw;
  const result: CompanionProgress = { phase, startedAt, updatedAt };
  if (raw.outcome === 'done' || raw.outcome === 'failed') result.outcome = raw.outcome;
  if (phase === 'thinking' && result.outcome === 'done' && typeof raw.durationMs === 'number' &&
      Number.isSafeInteger(raw.durationMs) && raw.durationMs >= 0) result.durationMs = raw.durationMs;
  if (typeof raw.target === 'string' && ['searching', 'reading', 'writing', 'editing', 'skill', 'browsing', 'opening'].includes(phase) &&
      !/[\\/?#\p{Cc}\p{Cf}]/u.test(raw.target) && !/^(?:https?|file):/i.test(raw.target)) {
    result.target = Array.from(raw.target).slice(0, 80).join('');
  }
  if (checklist && Number.isSafeInteger(checklist.total) && Number.isSafeInteger(checklist.done) &&
      checklist.total > 0 && checklist.done >= 0 && checklist.done <= checklist.total) {
    result.checklist = { done: checklist.done, total: checklist.total };
  }
  return result;
}

// An outstanding decision interrupts a pin without clearing it. Ordinary
// updates from another session never take the pin, even when they arrive last.
export function spotlight(activity: CompanionActivity, pin?: string, alert?: string, finished?: string) {
  const tasks = activity.tasks;
  const waiting = tasks.find(t => t.status === 'approval' || t.status === 'question');
  const running = tasks.filter(t => t.status === 'running');
  const selected = waiting ?? tasks.find(t => t.sessionId === alert && t.status === 'error')
    ?? running.find(t => t.sessionId === pin) ?? (running.length === 1 ? running[0] : undefined);
  return selected ?? (!running.length ? tasks.find(t => t.status === 'error')
    ?? tasks.find(t => t.status === 'completed' && t.sessionId === finished) : undefined);
}

export function droppedPosition(area: Rectangle, bounds: Rectangle): Point {
  const snap = (value: number, start: number, end: number) =>
    value <= start + 20 ? start : value >= end - 20 ? end : value;
  return {
    x: snap(bounds.x, area.x, area.x + area.width - bounds.width) + Math.round(bounds.width / 2),
    y: snap(bounds.y, area.y, area.y + area.height - bounds.height) + bounds.height,
  };
}

export function normalizeActivity(value: CompanionActivity): CompanionActivity {
  if (typeof value?.scope !== 'string' || !Array.isArray(value.tasks)) throw new Error('Invalid companion activity');
  const tasks = value.tasks.map(({ sessionId, title, status, progress: source, unreadId }) => {
    if (!sessionId || typeof sessionId !== 'string' || typeof title !== 'string'
      || !['approval', 'question', 'error', 'completed', 'running'].includes(status)) throw new Error('Invalid task');
    const progress = normalizeProgress(source);
    const readable = (status === 'completed' || status === 'error') && typeof unreadId === 'string' && unreadId;
    return { sessionId, status, title: title.slice(0, 80), ...(progress ? { progress } : {}), ...(readable ? { unreadId } : {}) };
  });
  return { scope: value.scope, connected: value.connected === true, tasks };
}
