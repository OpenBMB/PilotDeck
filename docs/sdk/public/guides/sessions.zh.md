# Session 管理

```ts
import { createPilotDeckClient } from "@pilotdeck/sdk";

const gatewayUrl = process.env.PILOTDECK_GATEWAY_URL!;
const authToken = process.env.PILOTDECK_GATEWAY_TOKEN!;
const projectKey = process.env.PILOTDECK_PROJECT_KEY ?? "demo";

const client = createPilotDeckClient({ gatewayUrl, authToken, projectKey });
const session = await client.sessions.create();
const run = client.runs.start({
  sessionId: session.sessionId,
  input: { type: "text", text: "分析最近的构建" },
});

for await (const event of run.events()) console.log(event.type);
console.log(await run.result());
client.close();
```

使用 `listSessions()`、`getSessionMessages()`、`forkSession()`、`exportSessionTranscript()` 和 `restoreSessionTranscript()` 完成查询和显式迁移。transcript 是 Gateway 权威数据；`SessionStore` 只是可选事件镜像。

分叉位置、压缩后重建、插件状态与文件恢复边界见[会话分支目标合同](../../../architecture/extension-session-contract.zh.md#5-session会话分支与上下文重建)。fork/restore 不自动恢复旧运行或回滚外部副作用；新增组合恢复保证仍待验证。输入接纳与应用的区分及 follow-up 目标语义见同文第 3 节，不能据此假定当前 SDK 已支持这些新增能力。
