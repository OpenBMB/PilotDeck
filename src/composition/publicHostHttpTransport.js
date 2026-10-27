import { logCaughtError } from './catchLogging.js';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { encodeHostCapabilityStream, isHostCapabilityStreamBody, PUBLIC_HOST_WIRE_HEADERS, PUBLIC_HOST_WIRE_OPERATIONS } from './publicHostWire.js';
/** Application transport on the existing authenticated Gateway HTTP server. */
export async function handlePublicHostHttpRequest(req, res, options) {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path !== '/api/module-host/describe' && path !== '/api/module-host/call')
        return false;
    const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `Bearer ${options.token}`) {
        send(401, { code: 'PUBLIC_HOST_TRANSPORT_UNAUTHORIZED' });
        return true;
    }
    if (req.method !== 'POST') {
        send(405, { code: 'PUBLIC_HOST_METHOD_NOT_ALLOWED' });
        return true;
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    let unclaimedBody;
    req.once('aborted', abort);
    res.once('close', abort);
    try {
        if (!options.resolve) {
            send(501, { code: 'PUBLIC_HOST_PORT_UNAVAILABLE' });
            return true;
        }
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
            const buffer = Buffer.from(chunk);
            bytes += buffer.length;
            if (bytes > 32 * 1024 * 1024) {
                send(413, { code: 'PUBLIC_HOST_INPUT_TOO_LARGE' });
                return true;
            }
            chunks.push(buffer);
        }
        let input;
        try {
            input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        }
        catch (error) {
            logCaughtError('host.http.parseInput', error);
            send(400, { code: 'PUBLIC_HOST_INPUT_INVALID' });
            return true;
        }
        const rawPrincipal = input?.principal;
        if (!rawPrincipal || !['pilotDeckUserId', 'tenantId', 'actorUserId'].every(name => typeof rawPrincipal[name] === 'string' && rawPrincipal[name].trim())
            || (rawPrincipal.agentId !== undefined && (typeof rawPrincipal.agentId !== 'string' || !rawPrincipal.agentId.trim()))) {
            send(400, { code: 'PUBLIC_HOST_PRINCIPAL_REQUIRED' });
            return true;
        }
        const principal = { pilotDeckUserId: rawPrincipal.pilotDeckUserId, tenantId: rawPrincipal.tenantId,
            actorUserId: rawPrincipal.actorUserId, ...(rawPrincipal.agentId !== undefined ? { agentId: rawPrincipal.agentId } : {}) };
        const provider = await options.resolve(principal);
        const operations = provider.operations.filter(operation => PUBLIC_HOST_WIRE_OPERATIONS.includes(operation));
        if (path.endsWith('/describe')) {
            send(200, { operations });
            return true;
        }
        if (!operations.includes(input.operation)) {
            send(409, { code: 'PILOTDECK_HOST_CAPABILITY_UNAVAILABLE' });
            return true;
        }
        if (!input.input || typeof input.input !== 'object' || Array.isArray(input.input)) {
            send(400, { code: 'PUBLIC_HOST_INPUT_INVALID' });
            return true;
        }
        if (['tenantId', 'tenant_id', 'actorUserId', 'actor_user_id', 'credentialId', 'agentId', 'agent_id'].some(name => Object.hasOwn(input.input, name))) {
            send(400, { code: 'PUBLIC_SCOPE_OVERRIDE' });
            return true;
        }
        const response = await provider.call(input.operation, input.input, { principal, signal: controller.signal });
        unclaimedBody = response.body;
        if (!Number.isInteger(response.status) || response.status < 100 || response.status > 599)
            throw Object.assign(new Error('Invalid host status'), { status: 502 });
        const headers = new Headers(response.headers);
        res.statusCode = response.status;
        for (const header of PUBLIC_HOST_WIRE_HEADERS)
            if (headers.has(header))
                res.setHeader(header, headers.get(header));
        const contentType = headers.get('content-type');
        if (isHostCapabilityStreamBody(response.body) && !contentType?.startsWith('application/x-ndjson') && !contentType?.startsWith('text/event-stream')) {
            throw Object.assign(new Error('Host stream content-type is required.'), { status: 502, code: 'PILOTDECK_HOST_RESPONSE_INVALID' });
        }
        if (contentType?.startsWith('application/x-ndjson') || contentType?.startsWith('text/event-stream')) {
            const body = response.body;
            if (!body)
                throw Object.assign(new Error('Missing host stream'), { status: 502 });
            const source = typeof body.getReader === 'function' ? Readable.fromWeb(body) : body;
            res.flushHeaders();
            unclaimedBody = undefined;
            await pipeline(Readable.from(encodeHostCapabilityStream(source, contentType)), res, { signal: controller.signal });
        }
        else if (response.rawBody !== undefined) {
            res.end(response.rawBody);
        }
        else if (response.body instanceof Uint8Array || (typeof response.body === 'string' && contentType && !contentType.includes('json'))) {
            res.end(response.body);
        }
        else {
            if (!contentType)
                res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify(response.body));
        }
    }
    catch (error) {
        logCaughtError('host.http.call', error, () => controller.signal.aborted ? 'debug' : 'warn');
        if (controller.signal.aborted || res.headersSent || res.destroyed) {
            if (!res.destroyed)
                res.destroy();
        }
        else {
            const cause = error;
            send(cause.status ?? 502, { code: cause.code ?? 'PUBLIC_HOST_TRANSPORT_FAILED', message: cause.message });
        }
    }
    finally {
        try {
            if (isHostCapabilityStreamBody(unclaimedBody))
                await closeUnclaimedStream(unclaimedBody);
        }
        finally {
            req.removeListener('aborted', abort);
            res.removeListener('close', abort);
        }
    }
    return true;
}
async function closeUnclaimedStream(body) {
    const stream = body;
    if (typeof stream.cancel === 'function') {
        await stream.cancel();
        return;
    }
    const iterator = stream[Symbol.asyncIterator]?.();
    let result = await iterator?.return?.();
    while (result && !result.done)
        result = await iterator.next();
}
