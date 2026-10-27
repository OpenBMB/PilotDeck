// Package-private mirror of host assembly semantics; parity is checked outside this package.
export type SdkModuleAssemblyScope = Readonly<{
  kind: "process" | "project" | "session" | "turn" | "operation";
  id: string;
}>;

export type SdkModuleAssemblyPort = Readonly<{
  port: string;
  version: string;
  methods: readonly string[];
  capabilities: readonly string[];
}>;

export type SdkModuleAssemblyDependency = Readonly<{
  providerId: string;
  port: string;
  version: string;
  methods: readonly string[];
}>;

export type SdkModuleAssemblyCapability = Readonly<{
  providerId: string;
  port: string;
  capability: string;
}>;

/** Trusted host selection for one instance, independent of wire/config versions. */
export type SdkModuleAssemblyRecord = Readonly<{
  moduleId: string;
  instanceId: string;
  contract: string;
  contractVersion: string;
  implementationId: string;
  scope: SdkModuleAssemblyScope;
  instancePolicy: "single" | "parallel";
  provides: readonly SdkModuleAssemblyPort[];
  requires: readonly SdkModuleAssemblyDependency[];
  requiredCapabilities: readonly SdkModuleAssemblyCapability[];
  optionalCapabilities: readonly (SdkModuleAssemblyCapability & { defaultBehavior: string })[];
  safetyCapabilities: readonly SdkModuleAssemblyCapability[];
  /** Explicit candidates for a future selection; never automatic fallbacks. */
  alternatives: readonly string[];
  owner: string;
  state: readonly Readonly<{
    entity: string;
    field: string;
    kind: "authority" | "projection" | "cache" | "ephemeral";
    source: string;
    revision: string;
    persistenceOwner: string;
  }>[];
  lifecycle: Readonly<{
    activate: string;
    ready: string;
    stopAccepting: string;
    drain: string;
    dispose: string;
    rollback: string;
  }>;
  observation: Readonly<{
    tracking: "runtime-record" | "incomplete";
    producer: string;
    entities: readonly string[];
    queryScope: string;
    gaps: string;
  }>;
}>;

function nonempty(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Invalid module assembly ${label}.`);
}

function strings(values: readonly string[], label: string): void {
  if (!Array.isArray(values)) throw new Error(`Missing module assembly ${label}.`);
  const seen = new Set<string>();
  for (const value of values) {
    nonempty(value, label);
    if (seen.has(value)) throw new Error(`Duplicate module assembly ${label}: ${value}.`);
    seen.add(value);
  }
}

/** Pure validation and dependency ordering. No instance factory runs here. */
export function validateSdkModuleAssembly(records: readonly SdkModuleAssemblyRecord[]): readonly SdkModuleAssemblyRecord[] {
  records = records.map((record) => freezeRecord(structuredClone(record)));
  const selected = new Map<string, SdkModuleAssemblyRecord>();
  const scopes = new Map<string, SdkModuleAssemblyRecord[]>();
  const authorities = new Set<string>();
  for (const record of records) {
    for (const key of ["moduleId", "instanceId", "contract", "contractVersion", "implementationId", "owner"] as const) {
      nonempty(record[key], key);
    }
    if (selected.has(record.instanceId)) throw new Error(`Duplicate module instance: ${record.instanceId}.`);
    selected.set(record.instanceId, record);
    if (!["process", "project", "session", "turn", "operation"].includes(record.scope?.kind)) throw new Error("Invalid module scope.");
    nonempty(record.scope.id, "scope.id");
    if (record.instancePolicy !== "single" && record.instancePolicy !== "parallel") throw new Error("Invalid module instance policy.");
    const scopeKey = JSON.stringify([record.moduleId, record.scope.kind, record.scope.id]);
    const peers = scopes.get(scopeKey) ?? [];
    if (peers.length && (record.instancePolicy === "single" || peers.some((peer) => peer.instancePolicy === "single"))) {
      throw new Error(`Conflicting single module instance: ${record.moduleId}.`);
    }
    peers.push(record);
    scopes.set(scopeKey, peers);
    for (const key of ["provides", "requires", "requiredCapabilities", "optionalCapabilities", "safetyCapabilities", "state"] as const) {
      if (!Array.isArray(record[key])) throw new Error(`Missing module assembly ${key}.`);
    }
    strings(record.alternatives, "alternatives");
    const ports = new Set<string>();
    for (const provided of record.provides) {
      nonempty(provided.port, "provided port");
      nonempty(provided.version, "provided version");
      if (ports.has(provided.port)) throw new Error(`Duplicate provided port: ${provided.port}.`);
      ports.add(provided.port);
      strings(provided.methods, "methods");
      strings(provided.capabilities, "capabilities");
    }
    for (const state of record.state) {
      for (const key of ["entity", "field", "source", "revision", "persistenceOwner"] as const) nonempty(state[key], `state.${key}`);
      if (!["authority", "projection", "cache", "ephemeral"].includes(state.kind)) throw new Error("Invalid module state kind.");
      if (state.kind === "authority") {
        const key = JSON.stringify([record.scope.kind, record.scope.id, state.entity, state.field]);
        if (authorities.has(key)) throw new Error(`Duplicate state owner: ${state.entity}.${state.field}.`);
        authorities.add(key);
      }
    }
    if (!record.lifecycle) throw new Error("Missing module lifecycle.");
    for (const key of ["activate", "ready", "stopAccepting", "drain", "dispose", "rollback"] as const) nonempty(record.lifecycle[key], `lifecycle.${key}`);
    const observation = record.observation;
    if (!observation || !["runtime-record", "incomplete"].includes(observation.tracking)) throw new Error("Missing module observation coverage.");
    for (const key of ["producer", "queryScope", "gaps"] as const) nonempty(observation[key], `observation.${key}`);
    strings(observation.entities, "observation.entities");
  }
  const dependencies = new Map<string, Set<string>>();
  for (const record of records) {
    const edges = new Set<string>();
    const resolvePort = (providerId: string, port: string) => {
      nonempty(providerId, "dependency providerId");
      nonempty(port, "dependency port");
      return selected.get(providerId)?.provides.find((provided) => provided.port === port);
    };
    for (const dependency of record.requires) {
      nonempty(dependency.version, "dependency version");
      strings(dependency.methods, "required methods");
      const provided = resolvePort(dependency.providerId, dependency.port);
      if (!provided || provided.version !== dependency.version || dependency.methods.some((method) => !provided.methods.includes(method))) {
        throw new Error(`Unsatisfied module dependency: ${record.instanceId} -> ${dependency.providerId}/${dependency.port}@${dependency.version}.`);
      }
      edges.add(dependency.providerId);
    }
    for (const capability of [...record.requiredCapabilities, ...record.safetyCapabilities]) {
      nonempty(capability.capability, "required capability");
      const provided = resolvePort(capability.providerId, capability.port);
      if (!provided?.capabilities.includes(capability.capability)) throw new Error(`Missing required or safety capability: ${capability.capability}.`);
      if (capability.providerId !== record.instanceId) edges.add(capability.providerId);
    }
    for (const capability of record.optionalCapabilities) {
      nonempty(capability.capability, "optional capability");
      nonempty(capability.defaultBehavior, "optional defaultBehavior");
      const provided = resolvePort(capability.providerId, capability.port);
      if (provided?.capabilities.includes(capability.capability) && capability.providerId !== record.instanceId) edges.add(capability.providerId);
    }
    dependencies.set(record.instanceId, edges);
  }
  const ordered: SdkModuleAssemblyRecord[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (record: SdkModuleAssemblyRecord): void => {
    if (visited.has(record.instanceId)) return;
    if (visiting.has(record.instanceId)) throw new Error(`Cyclic module dependency: ${record.instanceId}.`);
    visiting.add(record.instanceId);
    for (const dependency of dependencies.get(record.instanceId)!) visit(selected.get(dependency)!);
    visiting.delete(record.instanceId);
    visited.add(record.instanceId);
    ordered.push(record);
  };
  for (const record of records) visit(record);
  return Object.freeze(ordered);
}

function freezeRecord<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeRecord(child);
    Object.freeze(value);
  }
  return value;
}

type SdkAssemblyRole = "control" | "query" | "warm-query";
type HostedServerKind = "hooks" | "mcp";

function record(input: Pick<SdkModuleAssemblyRecord, "moduleId" | "instanceId" | "contract" | "implementationId" | "owner" | "provides" | "requires" | "state" | "lifecycle">): SdkModuleAssemblyRecord {
  return {
    ...input, contractVersion: "1", scope: { kind: "process", id: "sdk-local" }, instancePolicy: "parallel",
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    observation: {
      tracking: "incomplete", producer: input.implementationId, entities: input.state.map(state => state.entity),
      queryScope: "This selected SDK object only; no global registry.",
      gaps: "No remote business-state authority, cross-process recovery or external callback drain certification.",
    },
  };
}

/** Validate the selected object without connecting or invoking its methods. */
export function sdkClientAssemblyRecords(role: SdkAssemblyRole, transport: object, native: boolean): readonly SdkModuleAssemblyRecord[] {
  const methods = ["connect", "request", "stream", "close"];
  for (const method of methods) {
    if (typeof (transport as Record<string, unknown>)[method] !== "function") {
      throw new TypeError(`Selected SDK Gateway transport is missing ${method}.`);
    }
  }
  const transportId = "sdk:transport";
  return validateSdkModuleAssembly([
    record({
      moduleId: "M21.c", instanceId: transportId, contract: "sdk.gateway-transport",
      implementationId: native ? "GatewayTransport" : "host-selected:GatewayTransportClient", owner: role,
      provides: [{ port: "gateway-transport", version: "1", methods, capabilities: [] }], requires: [],
      state: [{ entity: "sdk.delivery", field: "pending/streams", kind: "ephemeral", source: "Original Gateway frames",
        revision: "request/run identity", persistenceOwner: "none; Gateway/Host Transcript retains business facts" }],
      lifecycle: {
        activate: "Original connect() opens the selected transport; validation invokes nothing.",
        ready: "Original connect() resolves readiness.", stopAccepting: "Original close() seals transport admission.",
        drain: native ? "close() terminates local streams and pending requests; remote execution is independent."
          : "The injected transport owns its close semantics; actual external drain is not inferred.",
        dispose: "This SDK consumer owns this dedicated transport's close; no shared control transport is closed by a query.",
        rollback: "Original initialization catch closes its selected transport.",
      },
    }),
    record({
      moduleId: "M21.c", instanceId: `sdk:${role}`, contract: `sdk.${role}`,
      implementationId: role === "query" ? "PilotDeckQueryImpl" : role === "control" ? "PilotDeckClient" : "PilotDeckWarmQuery",
      owner: role === "query" ? "query caller" : "SDK caller",
      provides: [{ port: role, version: "1", methods: role === "query" ? ["next", "result", "abort", "close"]
        : role === "control" ? ["connect", "query", "close"] : ["query", "close"], capabilities: [] }],
      requires: [{ providerId: transportId, port: "gateway-transport", version: "1", methods }],
      state: [{ entity: `sdk.${role}`, field: "lifecycle/result", kind: "projection", source: "Original Gateway events and local caller cancellation",
        revision: "sessionId/runId", persistenceOwner: "none; optional session mirror is non-authoritative" }],
      lifecycle: {
        activate: role === "query" ? "Original lazy initialize owns per-query transport and hosted hook bridge."
          : role === "control" ? "Create the dedicated control transport; queries receive separate transports."
            : "Connect the selected dedicated transport before returning the warm handle.",
        ready: "Original readiness and initialization continuations retain their stop checks.",
        stopAccepting: "Original close/abort fences further local initialization and admission.",
        drain: "Original iterator consumes lifecycle tails; void close is not a promise of remote execution drain.",
        dispose: role === "query" ? "Original close releases its transport and hook bridge; caller MCP endpoints retain their declared ownership."
          : "Original close releases the dedicated transport; warm query transfers it to its single query.",
        rollback: "Original failure paths release only resources started by that initialization.",
      },
    }),
  ]);
}

/** Records the SDK listener owner, never authority over native Hook/MCP effects. */
export function sdkServerAssemblyRecords(kind: HostedServerKind): readonly SdkModuleAssemblyRecord[] {
  const implementationId = kind === "hooks" ? "HostedHookServer" : "PilotDeckMcpServerImpl";
  return validateSdkModuleAssembly([record({
    moduleId: "M21.c", instanceId: `sdk:hosted-${kind}`, contract: `sdk.hosted-${kind}`, implementationId,
    owner: kind === "hooks" ? "query hook bridge" : "MCP server caller",
    provides: [{ port: `hosted-${kind}`, version: "1", methods: ["start", "close"], capabilities: ["local-http-listener"] }],
    requires: [], state: [{ entity: `sdk.hosted-${kind}`, field: "endpoint/activeCalls", kind: "ephemeral",
      source: "Original listener generation", revision: "startPromise/closePromise", persistenceOwner: "none" }],
    lifecycle: {
      activate: "Original start owns one listener generation.", ready: "Original start awaits listen and publishes its endpoint.",
      stopAccepting: "Original close aborts active call signals and closes the listener.",
      drain: kind === "hooks"
        ? "Original close waits pending start, HTTP listener/request closure and original admitted callback settlement, including callbacks pending after abort or timeout."
        : "Original close waits pending start and HTTP listener closure; callbacks that ignore abort are not certified drained.",
      dispose: "Original close releases the listener, preserving caller ownership of callback resources.",
      rollback: "Original failed start closes its partially acquired HTTP server before rejecting.",
    },
  })]);
}


