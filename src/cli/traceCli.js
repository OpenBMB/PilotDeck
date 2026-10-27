import { queryRuntimeTrace } from "../agent/runtime/observation/TraceStore.js";
import { resolveInvocationStorageConfig } from "../storage/invocationStorage.js";
export async function runTraceCli(argv) {
    if (argv[0] !== "query")
        throw new Error("Expected trace query");
    const options = new Map();
    const allowed = new Set(["--session", "--turn", "--model-call", "--message", "--workspace", "--format"]);
    for (let i = 1; i < argv.length; i += 2) {
        if (!allowed.has(argv[i]) || !argv[i + 1] || argv[i + 1].startsWith("--") || options.has(argv[i]))
            throw new Error(`Invalid trace option: ${argv[i]}`);
        options.set(argv[i], argv[i + 1]);
    }
    const sessionId = options.get("--session");
    if (!sessionId)
        throw new Error("trace query requires --session");
    if (["--turn", "--model-call", "--message"].filter(key => options.has(key)).length !== 1)
        throw new Error("Choose one of --turn, --model-call or --message");
    const format = options.get("--format") ?? "text";
    if (!["text", "json"].includes(format))
        throw new Error("Trace format must be text or json");
    const result = await queryRuntimeTrace(resolveInvocationStorageConfig(), { sessionId, turnId: options.get("--turn"),
        modelCall: options.get("--model-call"), messageId: options.get("--message"), workspaceId: options.get("--workspace") });
    if (format === "json")
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else {
        process.stdout.write(`Trace ${sessionId}: ${result.completeness}; reconstructable=${result.reconstructable}\n`);
        for (const reason of result.reasons)
            process.stdout.write(`  ${reason}\n`);
        for (const record of result.records)
            process.stdout.write(`${record.producerId}:${record.producerSequence} ${record.name} ${JSON.stringify(record.correlation)} ${JSON.stringify(record.data)}\n`);
    }
}
