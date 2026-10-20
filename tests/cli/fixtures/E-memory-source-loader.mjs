import { registerHooks } from "node:module";

// Exercise the current embedded source without rebuilding shared package output.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "edgeclaw-memory-core") {
      return nextResolve(new URL("../../../src/context/memory/edgeclaw-memory-core/src/index.ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});
