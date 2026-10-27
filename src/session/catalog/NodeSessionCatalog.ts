import { listProjectSessions } from "../storage/SessionList.js";
import type { SessionCatalogPort } from "./SessionCatalogPort.js";
import { randomUUID } from "node:crypto";
import { sessionModuleAssembly } from "../storage/SessionModuleAssembly.js";
import type { SessionReadSideModuleAssemblySnapshot } from "../history/ProjectSessionTranscriptReader.js";

/** Native JSONL-backed provider for the read-only SessionCatalogPort. */
export function createNodeSessionCatalog(): SessionCatalogPort & { getModuleAssemblySnapshot(): SessionReadSideModuleAssemblySnapshot } {
  const catalog: SessionCatalogPort & { getModuleAssemblySnapshot(): SessionReadSideModuleAssemblySnapshot } = {
    list(input) {
      return listProjectSessions(input);
    },
    getModuleAssemblySnapshot: () => snapshot,
  };
  const record = sessionModuleAssembly({ moduleId: "SessionCatalogPort", scope: { kind: "operation", id: randomUUID() },
    implementationId: "NodeSessionCatalog", owner: "NodeSessionCatalog/listProjectSessions", port: catalog, requiredMethods: ["list"], entities: [],
    state: [{ entity: "session.catalog", field: "view", kind: "projection", source: "original native session files",
      revision: "per-list filesystem read", persistenceOwner: "original session persistence owner" }],
    lifecycle: { activate: "Construct stateless native list facade without reading files.", ready: "list reads existing native project sessions.",
      stopAccepting: "Caller controls list admission; no independent stop port.", drain: "Each original list promise settles with result or original error.",
      dispose: "No persistent resource or independent disposer.", rollback: "Propagate original filesystem/validation failure; no repair or runtime replay." } });
  const snapshot = Object.freeze({ records: Object.freeze([record]), bindings: Object.freeze([Object.freeze({ value: catalog, record })]) });
  return catalog;
}
