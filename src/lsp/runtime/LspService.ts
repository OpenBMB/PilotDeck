import { extname } from "node:path";
import type { LspProvider, LspQueryRequest, LspService as Service } from "../protocol/types.js";
import { LspError } from "../protocol/errors.js";

/** Session-owned language providers; ambiguous extension ownership is rejected. */
export class LspService implements Service {
  private readonly providers = new Map<string, LspProvider>();
  private closed = false;
  registerProvider(provider: LspProvider): () => Promise<void> {
    if (this.closed) throw new LspError("LSP service is disposed", "LSP_DISPOSED");
    if ([...this.providers.values()].some(existing => existing.id === provider.id
      || Object.keys(existing.extensionToLanguage).some(key => key in provider.extensionToLanguage))) {
      throw new LspError("Conflicting language provider", "LSP_CONFLICT");
    }
    this.providers.set(provider.id, provider);
    return async () => { await provider.dispose?.(); this.providers.delete(provider.id); };
  }
  async query(request: LspQueryRequest, signal?: AbortSignal) {
    if (this.closed) throw new LspError("LSP service is disposed", "LSP_DISPOSED");
    if (!["goToDefinition", "findReferences", "goToImplementation", "hover"].includes(request.operation)
      || !Number.isInteger(request.position.line) || request.position.line < 0
      || !Number.isInteger(request.position.character) || request.position.character < 0) {
      throw new LspError("Invalid LSP query", "LSP_MALFORMED_RESPONSE");
    }
    const extension = extname(request.filePath).toLowerCase();
    const provider = [...this.providers.values()].find(value => value.extensionToLanguage[extension]);
    if (!provider) throw new LspError("No language provider is configured", "LSP_UNAVAILABLE");
    return provider.query({ ...request, languageId: provider.extensionToLanguage[extension] }, signal);
  }
  async dispose() {
    this.closed = true;
    const results = await Promise.allSettled([...this.providers.values()].map(value => value.dispose?.()));
    const failures = results.filter((value): value is PromiseRejectedResult => value.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map(value => value.reason), "LSP cleanup failed");
    this.providers.clear();
  }
}
