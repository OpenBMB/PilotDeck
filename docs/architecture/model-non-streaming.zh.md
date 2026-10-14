# 非流式模型接入

只接受非流式请求的模型可以使用已有能力配置：

```yaml
model:
  providers:
    example:
      protocol: openai
      url: https://example.com/v1
      apiKey: your-api-key
      models:
        example-model:
          capabilities:
            supportsStreaming: false
```

该配置使模型运行时发送完整请求；OpenAI、OpenAI Responses、Anthropic 和 Google 均支持。程序直接调用运行时时也可设置请求的 `stream: false`。其他情况默认请求流式输出。

HTTP 流式请求收到 `application/json` 或 `application/*+json` 时，会直接解析这次完整响应，不会重发请求。其他媒体类型继续按 SSE 处理；不支持把 JSON 错标为 SSE 的响应，也不会根据任意 HTTP 错误自动切换请求模式。

内部接口始终输出 `CanonicalModelEvent`：完整响应解析成功后一次性产生文本、thinking、工具调用、usage 和结束事件。AgentLoop 无需区分网络传输方式；非流式模型的首个内容事件需要等待完整响应。错误、取消和超时不会产生成功结束事件。
