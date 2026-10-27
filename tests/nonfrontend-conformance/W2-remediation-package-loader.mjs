import { pathToFileURL } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "edgeclaw-memory-core") {
    const entry = process.env.W2_MEMORY_PACKAGE_ENTRY;
    if (!entry) throw new Error("W2 isolated package entry required");
    return { url: pathToFileURL(entry).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
