# `@pilotdeck/sdk` examples

这些示例使用已安装的 `@pilotdeck/sdk` 公共入口，不依赖 PilotDeck 仓库内部模块。运行前设置：

```bash
export PILOTDECK_SDK_GATEWAY_URL=ws://127.0.0.1:8787
export PILOTDECK_SDK_AUTH_TOKEN=your-token
node basic-run.mjs
```

示例按 SOP 覆盖：基础调用、流式事件、权限回调、session resume/fork、last-turn replacement、abort、自定义 MCP 工具、无 Query 的 MCP resource 控制面、session plugin、structured output、调用方预算 hook 和 user dialog renderer。`mcp-resource.mjs` 通过 `client.mcp` 为一个已创建 session 配置、查询、重连和收紧 MCP 权限；SDK-hosted endpoint 必须由调用方保持存活，Gateway 始终拥有 MCP connection、session 与 tool lifecycle。`last-turn-replacement.mjs` 为原始 `runs.start()` 显式生成 `runId`，并将它作为 `expectedTurnId` 传给 `prepareLastTurnReplacement()` 预留 replacement run；只有 Gateway 可以在 `accepted_input` 后提交或在未启动时回滚事务。`plugins.mjs` 需要额外设置 `PILOTDECK_SDK_PLUGIN_PATH`，其绝对路径必须对 Gateway host 可见。`task-budget.mjs` 使用 `budget-hook.mjs`，按 `PILOTDECK_SDK_TASK_BUDGET_USD` 限制该调用方的单 session 预算；每个 session 创建独立 hook，费用未知时停止，不提供跨 session 的 project ceiling。`terminal-dialog.mjs` 使用 `createTerminalUserDialogHandler()` 回答 input/select/confirm/form，并把复杂 form field 回退为 JSON 输入。`browser-dialog.mjs` 是浏览器模块示例：应用设置 `window.PILOTDECK_GATEWAY_URL`/`window.PILOTDECK_GATEWAY_TOKEN`，`createDomBrowserDialogDriver()` 会在 `#pilotdeck-dialog-root` 或 `document.body` 下渲染 input/select/confirm/form DOM modal；应用也可以替换为自己的 React/Web Component driver。示例不会自动重放有副作用的请求；Gateway 仍是 session/run/permission 的权威。

`a2a-continuation.mjs` 使用公开 `@pilotdeck/sdk/a2a`，连接配置了 `--wait` 的 A2A host。设置 `PILOTDECK_A2A_ENDPOINT`、`PILOTDECK_A2A_TOKEN`，AUTH profile 另需 `PILOTDECK_A2A_TASK_TOKEN`。脚本只发送一次初始请求和一次回答，输出 task；失败后应先 GetTask 查询，不自动重发。示例使用 host admission profile，权限 allow 只允许首次运行，后续工具仍走原权限流程；AUTH 独立凭据通过 host 专用请求头传输，不代表标准身份提供商集成。
