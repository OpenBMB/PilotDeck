# Skill Evolve 使用指南（试用版）

## 1. 简介

**Skill Evolve** 是 PilotDeck 内置的**技能自进化元技能（Meta-Skill）**。它通过读取你与 Agent 的历史对话记录，自动完成：

1. **会话筛选与 100% 全量切段**：无损读取 PilotDeck / Codex 历史会话，避免遗漏中后段排障过程；
2. **因果归因与正交决策**：根据出错前的技能读取记录，判断应该新建（`NEW`）、只改触发词（`REVISE_TRIGGER`）、只改步骤正文（`REVISE_BODY`）还是合并去重（`MERGE_DEDUP`）；
3. **两阶段实测把关**：
   - **Phase A（带工具竞争的触发探测）**：验证正例召回、相似负例防误触、兄弟技能正交不打架；
   - **Phase B（隔离沙盒实跑）**：在真实工作区沙盒中验证自然触发、环境探测、非零改码与既有回归测试通过；
4. **安全安装与自动备份**：安装前自动备份旧技能，并通过 `verify-install.mjs` 校验格式、卫生规则与 `references/` 完整性。

---

## 2. 如何快速开始试用

### 前置条件
- 使用包含最新 `skill-evolve` 的 PilotDeck（分支 `codex/skill-evo-only`）。
- 本机或当前项目已有若干历史对话记录（PilotDeck 对话或 `~/.codex/sessions` 均可）。

### 方式一：斜杠命令直接调用（推荐）
`skill-evolve` 已内置为 PilotDeck 斜杠命令。在对话框输入 `/` 搜索并选择 **`/skill-evolve`**：

```text
/skill-evolve
```

也可以在命令后直接指定单个会话（**跳过全量扫描和打分，直接进入切段与提炼**），或补充范围说明：

```text
/skill-evolve --session <session-id>
/skill-evolve 只分析当前项目最近的历史会话，帮我把反复踩坑的流程沉淀成 skill，安装到当前项目
```

### 方式二：自然语言触发
在对话框中直接输入：

```text
请使用 skill-evolve，从我最近的历史会话中提炼可复用的项目 skill。
```

### 交互模式 vs 全自动模式
- **交互模式（默认推荐）**：会在两个关键节点暂停确认——① 选定候选会话后确认分析范围；② 实测通过后确认安装到**项目级**（`<项目>/.pilotdeck/skills/`）还是**用户级**（`~/.pilotdeck/skills/`）。
- **全自动模式（免确认）**：
  ```text
  /skill-evolve 请以 headless auto 模式运行，分析全部相关历史会话，自动验证并安装到当前项目 .pilotdeck/skills/
  ```

---

## 3. 运行产物说明

运行完成后，你会看到两类产物：

1. **已安装并立即生效的 Skill**
   - 位置：`<项目>/.pilotdeck/skills/<slug>/SKILL.md`（及可选的 `references/` 外部协议/代码参考文件），或用户级 `~/.pilotdeck/skills/<slug>/`。
   - 后续新开会话时，PilotDeck 会自动把这些 skill 纳入目录，在匹配到对应意图时自然触发；你也可以随时通过 `/<slug>` 手动调用。
2. **完整可追溯的演化过程记录**
   - 位置：`<项目>/.pilotdeck/skill-evolve/<YYYYMMDD-HHmmss>/`
   - 核心文件：
     - `candidates.md`：候选会话打分表
     - `segments.json` / `segments.md`：全量无遗漏切段结果
     - `subtask-types.md` / `evidence/*.md`：子系统分类与失败证据
     - `student-profile.md`：执行模型能力画像
     - `decision.md`：新建 / 改触发 / 改正文 / 合并归因决策
     - `<slug>/eval-report.md`：Phase A + Phase B 两阶段实测报告
     - `install-report.md`：最终安装清单、备份路径与校验回执

---

## 4. 进阶定制

- **自定义会话目录**：通过环境变量指定要分析的会话源：
  - `CODEX_SESSIONS_ROOT=/path/to/codex-sessions`
  - `PILOT_HOME=/path/to/pilot-home`
- **增量演进已有 Skill**：直接再次运行 `/skill-evolve`，它会自动读取现有技能库，对已有技能做局部补丁更新并在 `<work>/backup/<slug>/` 留存备份。
- **直接调用内置工具脚本**（调试或二次开发用）：
  - `node skills/skill-evolve/scripts/sessions.mjs list --all --source auto`
  - `node skills/skill-evolve/scripts/validate-segments.mjs <work>/segments.json`
  - `node skills/skill-evolve/scripts/verify-install.mjs --after <installed> --evaluated <evaluated>`

---

## 5. 试用反馈建议关注

体验完后，欢迎重点反馈以下 3 个问题：
1. **触发体验**：新开真实任务时，产出的 skill 能否自然触发？描述是否符合你的日常表达习惯？
2. **实用效果**：触发后是否真的减少了踩坑、避免了臆造接口或反复返工？
3. **粒度控制**：有没有把一次性杂事过度抽成通用 skill，或者把同一子系统拆得太碎？
