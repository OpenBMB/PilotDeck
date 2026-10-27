import { logCaughtError } from './catchLogging.js';
const invalid = (message) => Object.assign(new Error(message), { status: 502, code: 'PILOTDECK_HOST_RESPONSE_INVALID' });
export function isHostCapabilityStreamBody(value) {
    if (!value || typeof value !== 'object')
        return false;
    const body = value;
    return typeof body.getReader === 'function' || typeof body[Symbol.asyncIterator] === 'function';
}
/** Frame declared NDJSON objects once; existing SSE/NDJSON bytes stay intact. */
export async function* encodeHostCapabilityStream(chunks, contentType) {
    const iterator = Symbol.asyncIterator in chunks ? chunks[Symbol.asyncIterator]() : chunks[Symbol.iterator]();
    let ended = false;
    let primaryFailure;
    try {
        while (true) {
            const next = await iterator.next();
            if (next.done) {
                ended = true;
                break;
            }
            const chunk = next.value;
            if (typeof chunk === 'string' || chunk instanceof Uint8Array) {
                yield chunk;
            }
            else if (contentType?.startsWith('application/x-ndjson') && chunk !== null && typeof chunk === 'object' && !Array.isArray(chunk)) {
                let json;
                try {
                    json = JSON.stringify(chunk);
                }
                catch (error) {
                    logCaughtError('host.stream.serialize', error);
                    throw invalid('Host event must be JSON serializable.');
                }
                if (typeof json !== 'string')
                    throw invalid('Host event must be JSON serializable.');
                yield `${json}\n`;
            }
            else {
                throw invalid('Host stream requires bytes, strings, or declared NDJSON events.');
            }
        }
    }
    catch (error) {
        logCaughtError('host.stream.read', error, () => error instanceof Error && error.name === 'AbortError' ? 'debug' : 'warn');
        primaryFailure = { error };
        throw error;
    }
    finally {
        if (!ended) {
            try {
                // return() may yield from provider cleanup; retain ownership until done.
                let next = await iterator.return?.();
                while (next && !next.done)
                    next = await iterator.next();
            }
            catch (error) {
                logCaughtError('host.stream.cleanup', error);
                if (primaryFailure)
                    throw new AggregateError([primaryFailure.error, error], 'Host stream and cleanup failed.', { cause: primaryFailure.error });
                throw error;
            }
        }
    }
}
export const PUBLIC_HOST_WIRE_OPERATIONS = Object.freeze([
    'list_tools', 'create_tool', 'update_tool', 'test_tool', 'probe_unsaved_tool', 'remove_tool',
    'list_general_skills', 'import_general_skill', 'publish_general_skill', 'archive_general_skill', 'test_general_skill',
    'list_model_catalog', 'extract_sop_text', 'model_prepare', 'model_stream', 'file_parse',
    'task_start', 'task_status', 'task_result', 'task_cancel', 'task_events',
    'read_sop_authority',
]);
export const PUBLIC_HOST_WIRE_HEADERS = Object.freeze([
    'content-type', 'etag', 'retry-after', 'x-request-id', 'x-pilotdeck-model-id', 'x-pilotdeck-provider-id',
]);
