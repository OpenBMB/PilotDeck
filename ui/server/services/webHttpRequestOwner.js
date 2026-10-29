/** Owns returned Express handler Promises independently of response lifetime. */
export function createWebHttpRequestOwner(app) {
  let stopping = false, disposed = false, disposal, resolveDisposal;
  let pending = 0;
  const requests = new WeakMap();
  const activeRequests = new Set();
  const acquire = req => {
    const state = requests.get(req);
    state.pending++;
    pending++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      state.pending--;
      if (state.pending === 0) activeRequests.delete(state);
      pending--;
      if (stopping && pending === 0) {disposed = true; resolveDisposal();}
    };
  };
  const wrappedLayers = new WeakSet();
  const wrappedParameters = new WeakSet();
  const admitRequest = (req, res, next) => {
    if (stopping) {
      res.status(503).json({error: {code: 'WEB_SHUTTING_DOWN', message: 'Server shutting down.'}});
      return;
    }
    const state = {controller: new AbortController(), pending: 0};
    requests.set(req, state);
    activeRequests.add(state);
    req.webHttpRequestSignal = state.controller.signal;
    const release = acquire(req);
    const complete = () => {res.off('finish', complete); res.off('close', complete); release();};
    res.once('finish', complete);
    res.once('close', complete);
    visitRouter(app._router);
    next();
  };
  app.use(admitRequest);
  const frameworkLayers = new Set(app._router.stack.slice(0, 2));

  const invoke = (handler, receiver, args, req, next) => {
    // A previously admitted middleware chain may enter its next handler after
    // shutdown starts; its parent Promise still owns that continuation.
    if (disposed || !requests.has(req)) return next();
    const release = acquire(req);
    let result;
    try {result = handler.apply(receiver, args);} catch (error) {release?.(); throw error;}
    if (!result || typeof result.then !== 'function') {release?.(); return result;}
    return Promise.resolve(result).then(
      value => {release?.(); return value;},
      error => {try {next(error);} finally {release?.();}},
    );
  };

  const visitRouter = router => {
    for (const callbacks of Object.values(router?.params ?? {})) {
      for (let i = 0; i < callbacks.length; i++) {
        const handler = callbacks[i];
        if (wrappedParameters.has(handler)) continue;
        const wrapped = function(req, res, next, value, name) {
          const continuation = (...args) => {visitRouter(app._router); return next(...args);};
          return invoke(handler, this, [req, res, continuation, value, name], req, continuation);
        };
        wrappedParameters.add(wrapped);
        callbacks[i] = wrapped;
      }
    }
    visit(router?.stack);
  };
  const visit = stack => {
    for (const layer of stack ?? []) {
      const handler = layer.handle;
      if (handler === admitRequest || frameworkLayers.has(layer)) continue;
      if (layer.route) {visit(layer.route.stack); continue;}
      if (handler.stack) {visitRouter(handler); continue;}
      if (wrappedLayers.has(layer)) continue;
      wrappedLayers.add(layer);
      // Express selects error middleware by function arity.
      if (handler.length === 4) {
        layer.handle = function(error, req, res, next) {
          const continuation = (...args) => {visitRouter(app._router); return next(...args);};
          return invoke(handler, this, [error, req, res, continuation], req, continuation);
        };
      } else if (handler.length <= 3) {
        layer.handle = function(req, res, next) {
          const continuation = (...args) => {visitRouter(app._router); return next(...args);};
          return invoke(handler, this, [req, res, continuation], req, continuation);
        };
      }
    }
  };
  const disposeAsync = () => {
    if (disposal) return disposal;
    stopping = true;
    disposal = new Promise(resolve => {resolveDisposal = resolve;});
    for (const {controller} of activeRequests) {
      controller.abort(new DOMException('Web server shutting down', 'AbortError'));
    }
    if (pending === 0) {disposed = true; resolveDisposal();}
    return disposal;
  };
  return {trackHandlers: () => visitRouter(app._router), disposeAsync};
}
