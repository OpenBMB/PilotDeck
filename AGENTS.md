# 开发规范

本文件适用于本仓库。新增和修改 TypeScript 代码时，遵循以下两份指南：

- [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html)：TypeScript 语言使用、类型、命名、导入导出及代码风格规范。
- [Clean Code TypeScript](https://github.com/labs42io/clean-code-typescript)：可读性、函数与模块职责、重复代码、错误处理和测试设计原则。

## 应用方式

- 实施前按改动内容查阅指南相关章节，不要求每次通读全文。
- 用户明确要求和适用的项目约定优先；其次遵循 Google TypeScript Style Guide，Clean Code TypeScript 作为设计补充。两份指南冲突时优先采用 Google 的规范。
- 尊重仓库现有编译器、格式化和 lint 配置；不因引入指南而擅自修改工具链或全仓格式化。
- 对新增代码和本次修改涉及的代码应用规范。历史代码按需渐进整理，保持改动范围聚焦，保留无关用户改动。
- 使用清晰命名、明确类型和单一职责；减少重复实现、无意义透传和不必要抽象，不以拆文件或新增接口数量衡量代码质量。
- 重构保持现有功能、协议和状态所有权；需要改变行为时明确说明，不以“clean code”为由直接删除仍有调用方的兼容逻辑。
- 运行与改动相关的最小有效检查；文档修改不要求运行代码测试，不因风格整理默认执行无关全量测试。

本文件补充上级 `AGENTS.md` 的 Global Execution Discipline，不替代其执行约束。
