---
name: skill-evolve
description: Make sure to use this skill FIRST (before running bash or searching workspace files) whenever the user wants to mine, distill, extract, evolve, or verify reusable skills from past PilotDeck or Codex conversations, recurring failures, or user corrections — even if they don't name skill-evolve. 每当用户希望从历史对话或过去会话中查找重复失败、提炼或演化沉淀可复用 Skill 并进行验证安装时，务必先读取并执行本技能（不要先用 bash 盲搜工作区或缓存目录）。Do not use for writing a brand-new skill from scratch without conversation history (use skill-creator instead).
---

# Skill Evolve (7-Step Paper Pipeline)

`pipeline: 7-step-paper`

Extract durable, high-leverage skills from past conversations. Resolve both **context mismatch** (opening recall) and **model mismatch** (step adherence):
- Anchor skills around **recurring mid-task stages** defined by **observable entry states** (never hindsight root causes).
- Use **deterministic read-log attribution** to decouple trigger updates (`REVISE_TRIGGER`) from body updates (`REVISE_BODY`).
- Maintain a **student capability profile** (read by authors, never by diagnosis) to keep cues and steps within the executing model's reach.
- Eliminate library bloat via explicit matching, deduplication, and **strong orthogonality** (never split one subsystem into overlapping catalog entries).
- Verify both **Recall/Precision** and **Adherence** through a two-phase cascading `mock-eval` (Catalog Routing Probe + Natural-First Executable Sandbox) without statistical deadlocks.

```bash
SKILL_ROOT={{SKILL_ROOT_SHELL}}
SESSIONS="$SKILL_ROOT/scripts/sessions.mjs"
VALIDATE_SEGMENTS="$SKILL_ROOT/scripts/validate-segments.mjs"
VERIFY="$SKILL_ROOT/scripts/verify-install.mjs"
```

Create `<project root>/.pilotdeck/skill-evolve/<YYYYMMDD-HHmmss>/` as `<work>` and initialize `<work>/run.md`:

```md
---
kind: evolution-run
pipeline: 7-step-paper
version: 2
mode: auto
stage: select-sessions
status: running
---
```

Update `<work>/run.md` as each step completes and set `status: complete` once `<work>/install-report.md` is written. When creating multiple small Markdown or fixture files, batch them in parallel tool calls or a single shell command.

---

## Evolution Pipeline (7 Steps)

Run the 7 decoupled subskills in sequence:

### Step 1: Select High-Value Sessions (or Direct Session Fast-Path)
Run `subskills/select-sessions/SKILL.md`.
- **Direct Session Fast-Path (`--session <id>` or explicit session ID/key after `/skill-evolve`)**: If the user specifies one or more session IDs/keys (e.g., `/skill-evolve --session <id>` or `/skill-evolve <session-key>`):
  1. **Skip `sessions.mjs list` and candidate scoring completely** — do NOT scan the full session pool.
  2. Verify each specified session exists by reading its first chunk directly via `node "$SESSIONS" read <sessionId> --source auto --chunk-size 25 --chunk 1 --tool-chars 1200` (if not found, report the error and stop).
  3. Record the specified session(s) in `<work>/candidates.md` as `Selected (user-specified)` and proceed straight to Step 2a.
- **Pool Discovery Mode (no session specified)**: List sessions with `node "$SESSIONS" list --all --source auto --limit 50` and read raw transcripts in turn chunks via `node "$SESSIONS" read <sessionId> --source auto --chunk-size 25 --chunk 1` (or `--turns <start>-<end>`). **Never** write ad-hoc Python/Node transcript-parsing scripts.
- Score candidate sessions by user corrections (+3), task recurrence (+3), and input recoverability (+2).
- Produce `<work>/candidates.md`. In interactive mode, ask for quick confirmation; in headless auto mode (or direct `--session` mode), proceed directly.

### Step 2a: Full-Transcript Reading & Segmentation (D7 Validated)
Run `subskills/segment-sessions/SKILL.md`.
- For **every** selected session in `<work>/candidates.md`, read **ALL chunks `1/N` through `N/N`** via `node "$SESSIONS" read <sessionId> --source auto --chunk-size 25 --chunk <k> --tool-chars 1200` (**NEVER** stop at `chunk 1/N`).
- Partition each complete trajectory `1..T` into contiguous 1-based inclusive segments `[start, end]` with **zero gaps and zero overlaps**, **folding setup/discovery turns into the nearest real capability segment** (never create standalone `env-probe` / `doc-navigate` setup segments).
- **Diagnosis Isolation**: Do NOT read `student-profile.md` during Step 2a.
- Output `<work>/segments.json` + `<work>/segments.md` and validate via `node "$VALIDATE_SEGMENTS" <work>/segments.json` (`"ok": true`).

### Step 2b: Extract `SubtaskType`s & Diagnostic Evidence
Run `subskills/extract-stages-evidence/SKILL.md`.
- Read `<work>/segments.json` and `<work>/segments.md` across all sessions (zooming into decisive turns via `node "$SESSIONS" read <sessionId> --source auto --turns <start>-<end> --tool-chars 1200` as needed).
- For every failure/correction, output exact integer `failing_step` ($t^*$ inside a validated segment), `scope: subtask | general` (`general` goes ONLY to `student-profile.md` / `global-conventions.md`, never a skill), `reason`, `model_note`, and `playbook_note`.
- Capture concrete observed API/protocol/schema contracts and regression boundaries in `<work>/evidence/<slug>.md` **for Step 6 `mock-eval` Phase B fixtures and optional Step 5 `v{k}/references/` external-protocol reference files** — keep repo-private paths and hardcoded RPC literals out of main `SKILL.md`.
- Map every `scope: subtask` segment into the append-only **`SubtaskType` registry (`<work>/subtask-types.md`, one `type/NNN` → at most ONE skill)** at **subsystem-level granularity** (consolidate multiple failure modes of the same technical subsystem into ONE `SubtaskType` rather than splitting into fragmented single-bug micro-types); preserve technical domain terms and never over-abstract into generic coding hygiene.
- **Diagnosis Isolation**: Do NOT read `student-profile.md` during Step 2b.
- Output `<work>/subtask-types.md`, `<work>/stages.md`, and `<work>/evidence/<slug>.md`.

### Step 3: Maintain Student Capability Profile
Run `subskills/profile-student/SKILL.md`.
- Aggregate durable model weaknesses from `<work>/evidence/*.md` into `<work>/student-profile.md` (and persist to `<project root>/.pilotdeck/skill-evolve/student-profile.md`).
- Isolate verified capabilities, recurring blindspots, and authoring guards.

### Step 4: Skill Library Matching & Attribution Decision
Run `subskills/attribute-decision/SKILL.md`.
- Compare stage entry states against existing `<available-skills>`.
- **Anti-Over-Generalization & Strong Orthogonality Gate**: **NEVER** emit generic coding-hygiene or generic search/navigation slugs (e.g., `env-probe`, `env-discovery`, `code-navigate`, `deep-codebase-navigation`, `contract-check`, `boundary-respecting-implementation`) and **NEVER** `MERGE_DEDUP` domain-mechanism failures into a broad coding-style skill (like `karpathy-guidelines`). Every skill in the evolved library MUST anchor on a concrete **technical domain subsystem** and be **strongly orthogonal** — **NEVER** split one technical subsystem across multiple overlapping skills (consolidate same-subsystem lifecycle, ordering, and routing into one cohesive skill so natural catalog triggers are never diluted). Route pure coding hygiene and generic codebase navigation to `global-conventions.md` (`scope: general`) or fold them into step 1 of domain skills.
- Apply deterministic routing based on read logs strictly before $t^*$:
  - No existing skill -> **`NEW`**
  - Exists, not opened before $t^*$ -> **`REVISE_TRIGGER`** (freeze body, rewrite `description` / `When to use`)
  - Exists, opened before $t^*$ but failed/corrected -> **`REVISE_BODY`** (freeze trigger, rewrite `Steps` / `Do not use when`)
  - Redundant or minor variant -> **`MERGE_DEDUP`**
  - Persistent multi-round failure -> **`DEPRECATE`**
  - Non-stage format issue -> **`UPDATE_GLOBAL_CONVENTIONS`**
- Output `<work>/decision.md`.

### Step 5: Draft & Evolve Skills
Run `subskills/draft-evolve/SKILL.md`.
- Condition on `<work>/student-profile.md`.
- **Mandatory Single-Line Frontmatter, Session-Language Alignment & Pushy Imperative Intent-First `description`**: Every `v{k}/SKILL.md` MUST begin with `---\nname: <slug>\ndescription: <single-line text>\n---` (PilotDeck ignores missing or multi-line YAML; **NEVER** use `>-`, `>`, `|-`, `|`, or indented continuation lines; keep under 1024 chars / ~100–200 words). **Align BOTH frontmatter `description:` AND the body with the user's primary language in the original sessions** (never English-only `description:` for non-English sessions; never copy literal user quotes). Counter model undertrigger by phrasing `description` in a **pushy imperative, user-intent-first style** (`Make sure to use this skill whenever... even if...` / `每当用户涉及……时务必使用此技能，即使用户只是以提问或间接方式提及……`), putting ALL `when to use` triggers inside `description`, focusing on **user intent** rather than internal implementation class names, and **NEVER** using passive tool-intro framing (`使用 X 进行 Y`, `This skill does...`, `Perform gap analysis...`).
- Enforce prefix-grounded observable triggers (no hindsight root causes), **De-Pollution ≠ De-Domain + Portable `SKILL.md` / `references/` Separation** (ALWAYS preserve concrete technical domain subsystem terminology and mechanism invariants — NEVER collapse domain skills into generic hygiene like `env-discovery` or `deep-codebase-navigation`; keep main `SKILL.md` portable without hardcoded repo paths, commit hashes, or repo-specific RPC literals, while placing **external host/platform protocol references and exact control-flow/fallback code patterns** into `<work>/<slug>/v{k}/references/` whenever a standalone package cannot discover external host contracts locally; teach **Workspace-Relative Environment-First Grounding** to discover actual local interfaces/tests and never invent undocumented parameters), **Action-Oriented Skill Rule & Mandatory Final Edit-and-Verify Step** (even on question-proposal intents, edit the locally discovered implementation file(s) and run existing local tests without tampering with canonical tests — NEVER stop at gap analysis), the Four-Part Step Contract, and **Evolving Issue Tracker (`issues.md`) + Bounded Patch Hunks (1–3 hunks)**.
- Write `<work>/<slug>/v{k}/SKILL.md` (plus optional `<work>/<slug>/v{k}/references/` pattern files) and `<work>/<slug>/cases.md` (containing BOTH Positive Recall / Negative Exclusion routing cases and 1 minimal `exec-1` Natural-First execution case with frozen primary + boundary/regression checks and `failure_feedback`).

### Step 6: Two-Phase Mock Evaluation (Recall + Adherence)
Run `subskills/mock-eval/SKILL.md`.
- **No `N/A` Exemptions**: EVERY skill created or modified in this run (`NEW`, `REVISE_*`, `MERGE_DEDUP`) MUST pass BOTH Phase A and Phase B — never mark a merged/updated skill `N/A`.
- **Phase A (Tool-Competing Trigger Probe — Synthetic + Real-Entry Replay + Cross-Sibling Orthogonality)**: Evaluate `pos-*` (substantive implicit-intent queries), `neg-*` (tricky near-miss negatives), **Track 2 Library-Level Real-Entry Replay (`real-1..N`)** from `<work>/evidence/*.md` kept in the **original session's primary language** (never translate), AND **Track 3 Cross-Sibling Orthogonality** (every skill's `pos-*` acts as a negative for all siblings; every `real-*` routes to at most 1 primary skill with zero sibling double-hits; colliding siblings route to `MERGE_DEDUP`). Run the probe with **tool competition enabled** (normal workspace tools alongside `read_skill`) rather than a paper-only multiple-choice quiz, and on `REVISE_TRIGGER` **generalize failures into broader intent categories** (never append a growing list of specific queries).
- **Phase B (Contract-Faithful Real Interactive Sandbox From Evidence)**: Materialize a minimal real workspace fixture derived from the failing segment's observed protocol/API contracts in `<work>/evidence/<slug>.md` (contract symbols live in the sandbox fixture & frozen oracle, NOT hardcoded in `SKILL.md`) into `<work>/sandbox/<slug>/exec-1/` with `v{k}/SKILL.md` (and any `v{k}/references/`) installed in `.pilotdeck/skills/` (no forced path prompt); run a real write-capable subagent where `read_skill` competes with live environment actions, verifying natural opening, local interface probing before edits (no fabricated parameters), **real non-zero code edits that flip the fail-before-fix contract check to PASS** while preserving backward-compatible regression checks (zero-edit or explanation-only replies automatically FAIL Adherence and trigger `REVISE_BODY`), frozen oracle integrity (restored before scoring), paired same-case non-regression gate, and zero leakage.
- Apply deterministic single-part bounded revision (`REVISE_TRIGGER` on recall miss; `REVISE_BODY` on adherence/oracle failure; update `<work>/<slug>/issues.md`; pass immediately if `v1` succeeds, at most 1 revision `v1 -> v2` per failing candidate).
- Output `<work>/<slug>/eval-report.md`.

### Step 7: Install & Report
Run `subskills/install-skill/SKILL.md`.
- Install only candidates that passed BOTH Phase A (Recall/Precision) and Phase B (Adherence).
- Back up any overwritten skill to `<work>/backup/<slug>/SKILL.md`.
- **Mandatory Verification CLI**: For **every** installed skill (both `NEW` and updated), run `node "$VERIFY" [--before <backup>] --after <installed> --evaluated <work>/<slug>/v{k}/SKILL.md --segments <work>/segments.json` and confirm `"ok": true` (byte-for-byte equality, valid single-line YAML frontmatter, correct `skills/<slug>/SKILL.md` path, body hygiene, non-dangling `references/` files, and validated D7 `<work>/segments.json`). If `"ok": false`, fix and re-verify before finishing — never install an unverified skill.
- In headless auto / isolated experiments, install to `<project root>/.pilotdeck/skills/<slug>/SKILL.md`, record the `node "$VERIFY"` results in `<work>/install-report.md`, and stop (do not run redundant post-install reuse loops).
