import { resolvePilotHome } from '../utils/pilotPaths.js';
import { SearchWorkerClient } from './search/searchWorkerClient.js';
import { ByteLru, SEARCH_KINDS, emptyResults, normalize, pageResults, stableId, validateInput } from './search/searchCommon.js';
export { listSearchProjects } from './search/searchRegistry.js';

const aliases = value => Object.entries(value || {}).filter(([, title]) => typeof title === 'string')
  .map(([id, title]) => [id, title.slice(0, 500)]).sort(([a], [b]) => a.localeCompare(b));

/** Shared jobs survive tab changes; source generations invalidate completed snapshots. */
export function createGlobalSearch({ listProjects, refreshOnQuery = Boolean(listProjects), pilotHome = resolvePilotHome(), ...options } = {}) {
  const worker = new SearchWorkerClient({ pilotHome, watch: !listProjects, ...options });
  const cache = new ByteLru(64 * 1024 * 1024, 128);
  const active = new Map();
  const pending = new Set();
  let closing;
  const checkOpen = () => { if (closing) throw new Error('Search is closed'); };
  // Project discovery runs outside the worker. Check ownership again after
  // it completes so a late result cannot start another worker on shutdown.
  const call = async (method, input) => {
    checkOpen();
    const request = worker.call(method, input);
    pending.add(request);
    try { return await request; }
    finally { pending.delete(request); }
  };
  const state = async () => {
    checkOpen();
    return call('state', listProjects ? { projects: await listProjects(), forceRefresh: refreshOnQuery } : undefined);
  };
  const search = async (body, { signal, onUpdate, userKey = 'local' } = {}) => {
    const input = validateInput(body); signal?.throwIfAborted();
    const started = performance.now();
    const current = await state(); checkOpen(); signal?.throwIfAborted();
    // Keep large per-user title maps out of the cache keys.
    const key = stableId(userKey, normalize(input.query), input.projectName || '', aliases(input.sessionTitles), aliases(input.projectNames));
    // Keep old subscribers alive until their tasks drain, but never attach a
    // fresh query to work started before a catalog change.
    const activeKey = `${current.generation}:${key}`;
    let job = active.get(activeKey) || cache.get(key);
    const cacheHit = Boolean(job && !current.dirty && job.revision === current.generation && Date.now() - job.updated <= 30_000);
    if (job && !active.has(activeKey) && !cacheHit) { cache.delete(key); job = null; }
    if (!job) job = { ...emptyResults(), stages: {}, revisions: {}, subscribers: new Set(), revision: current.generation, updated: Date.now(), tasks: {} };
    const kinds = input.kind === 'all' ? SEARCH_KINDS : [input.kind];
    let firstResultMs;
    const snapshot = () => {
      if (firstResultMs === undefined && kinds.some(kind => job.groups[kind].length)) firstResultMs = Math.round(performance.now() - started);
      return pageResults({ ...emptyResults(), groups: job.groups, partial: job.partial,
        pending: Object.fromEntries(SEARCH_KINDS.map(kind => [kind, kinds.includes(kind) && job.stages[kind] !== 'done'])),
        revision: job.revision, timings: { firstResultMs, elapsedMs: Math.round(performance.now() - started), cacheHit } }, input);
    };
    return new Promise((resolve, reject) => {
      const cleanup = () => { job.subscribers.delete(subscriber); signal?.removeEventListener('abort', abort); };
      const abort = () => {
        cleanup(); reject(signal.reason || new DOMException('Aborted', 'AbortError'));
        // Shared indexing continues. A cancelled subscriber cannot cancel another view.
      };
      const subscriber = { notify: () => {
        if (signal?.aborted) return;
        const next = snapshot();
        try { onUpdate?.(next); }
        catch (error) { cleanup(); reject(error); return; }
        if (kinds.every(kind => job.stages[kind] === 'done')) { cleanup(); resolve(next); }
      }, fail: error => { cleanup(); reject(error); } };
      job.subscribers.add(subscriber); signal?.addEventListener('abort', abort, { once: true });
      const notify = () => { for (const listener of [...job.subscribers]) listener.notify(); };
      for (const kind of kinds) {
        if (job.stages[kind]) continue;
        // A cached job may need a second kind. Remove the snapshot before
        // mutating it so no other generation can reuse the running object.
        if (!active.has(activeKey)) cache.delete(key);
        job.stages[kind] = 'running'; active.set(activeKey, job);
        job.tasks[kind] = worker.call('query', { ...input, kind }, { onUpdate: event => {
          job.groups[kind] = event.items; job.revisions[kind] = event.revision;
          job.revision = Math.min(...Object.values(job.revisions));
          job.partial = [...new Set([...job.partial.filter(item => item !== kind), ...event.partial])];
          notify();
        } }).then(result => {
          job.stages[kind] = 'done'; job.revisions[kind] = result.generation;
          job.revision = Math.min(...Object.values(job.revisions)); job.updated = Date.now();
          notify();
        }).catch(error => {
          delete job.stages[kind];
          for (const listener of [...job.subscribers]) listener.fail(error);
        }).finally(() => {
          delete job.tasks[kind];
          if (!Object.keys(job.tasks).length) {
            active.delete(activeKey);
            if (!closing && (cache.get(key)?.revision ?? -1) <= job.revision) {
              cache.set(key, job, Buffer.byteLength(JSON.stringify({ groups: job.groups, partial: job.partial })));
            }
          }
        });
      }
      subscriber.notify();
    });
  };
  search.warm = () => call('warm');
  search.invalidate = (projectName, kind) => { cache.clear(); return call('invalidate', { projectName, kind }); };
  search.metrics = async () => ({ ...(await state()), queryCacheBytes: cache.bytes, queryCacheEntries: cache.entries.size, activeQueries: active.size });
  search.close = () => {
    cache.clear();
    closing ??= Promise.allSettled([...pending, ...[...active.values()].flatMap(job => Object.values(job.tasks))])
      .then(() => worker.close());
    return closing;
  };
  return search;
}
