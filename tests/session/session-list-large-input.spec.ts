import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { searchChatHistory } from "../../src/session/search/searchChatHistory.js";
import { listProjectSessions, searchSessionsByTitle } from "../../src/session/storage/SessionList.js";

const NOW = "2026-08-16T09:00:00.000Z";
// Use the on-disk session ID shape. A colon creates an NTFS alternate data
// stream instead of a discoverable transcript on Windows.

function entry(type: string, sessionId: string, sequence: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { type, sessionId, turnId: "turn-1", sequence, createdAt: NOW, ...extra };
}

test("lists historical sessions whose large inline image hides metadata from the lite preview", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const largeSessionId = "web_s_large-image";
    const largeTitle = "Recovered PilotDeck session title";
    const largeInput = entry("accepted_input", largeSessionId, 1, {
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Build the briefing" },
          { type: "image", source: "base64", data: "x".repeat(2 * 1024 * 1024) },
        ],
      }],
    });
    const largeMetadata = entry("session_metadata", largeSessionId, 2, {
      metadata: { aiTitle: largeTitle, firstPrompt: "p".repeat(130 * 1024) },
    });
    const largeTail = entry("assistant_message", largeSessionId, 3, {
      message: { role: "assistant", content: [{ type: "text", text: `findable ${"y".repeat(160 * 1024)}` }] },
    });
    const latestInput = entry("accepted_input", largeSessionId, 4, {
      messages: [{ role: "user", content: [{ type: "text", text: "Latest prompt" }] }],
    });
    const modelSelectionPatch = entry("session_metadata", largeSessionId, 5, {
      metadata: { modelSelection: { mode: "auto" } },
    });
    await writeFile(
      join(chatDir, `${largeSessionId}.jsonl`),
      `${JSON.stringify(largeInput)}\n${JSON.stringify(largeMetadata)}\n${JSON.stringify(largeTail)}\n${JSON.stringify(latestInput)}\n${JSON.stringify(modelSelectionPatch)}\n`,
    );

    const smallSessionId = "web_s_small";
    await writeFile(
      join(chatDir, `${smallSessionId}.jsonl`),
      `${JSON.stringify(entry("session_metadata", smallSessionId, 1, { metadata: { aiTitle: "Small session" } }))}\n`,
    );

    const invalidSessionId = "web_s_invalid";
    const invalidTail = entry("assistant_message", invalidSessionId, 3, {
      message: { role: "assistant", content: [{ type: "text", text: "z".repeat(160 * 1024) }] },
    });
    await writeFile(
      join(chatDir, `${invalidSessionId}.jsonl`),
      `${JSON.stringify(largeInput).replace(largeSessionId, invalidSessionId)}\n`
        + '{"type":"session_metadata","metadata":{"aiTitle":\n'
        + `${JSON.stringify(invalidTail)}\n`,
    );

    const sessions = await listProjectSessions({ projectRoot, pilotHome });
    assert.deepEqual(
      sessions.map((session) => [session.sessionId, session.summary]).sort((a, b) => a[0].localeCompare(b[0])),
      [
        [largeSessionId, largeTitle],
        [smallSessionId, "Small session"],
      ],
    );

    const search = await searchChatHistory({ projectRoot, pilotHome, query: "findable" });
    assert.equal(search.matches.length, 1);
    assert.equal(search.matches[0].sessionId, largeSessionId);
    assert.equal(search.matches[0].sessionTitle, largeTitle);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("prefers a newer oversized metadata title over an older title in the lite head", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const sessionId = "web_s_new-fork-title";
    const oldMetadata = entry("session_metadata", sessionId, 1, {
      metadata: { title: "Old parent title" },
    });
    const filler = entry("assistant_message", sessionId, 2, {
      message: { role: "assistant", content: [{ type: "text", text: "x".repeat(160 * 1024) }] },
    });
    const newMetadata = entry("session_metadata", sessionId, 3, {
      metadata: { title: "New fork title", firstPrompt: "p".repeat(130 * 1024) },
    });
    await writeFile(
      join(chatDir, `${sessionId}.jsonl`),
      `${JSON.stringify(oldMetadata)}\n${JSON.stringify(filler)}\n${JSON.stringify(newMetadata)}\n`,
    );

    const sessions = await listProjectSessions({ projectRoot, pilotHome });
    assert.deepEqual(sessions.map((session) => [session.sessionId, session.summary]), [[sessionId, "New fork title"]]);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("preserves createdAt when metadata recovery has no lite summary", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const sessionId = "web_s_recovered-created-at";
    const largeInput = entry("accepted_input", sessionId, 1, {
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Create a presentation" },
          { type: "image", source: "base64", data: "x".repeat(2 * 1024 * 1024) },
        ],
      }],
    });
    const largeMetadata = entry("session_metadata", sessionId, 2, {
      metadata: { aiTitle: "Recovered title", firstPrompt: "p".repeat(130 * 1024) },
    });
    const largeTail = entry("assistant_message", sessionId, 3, {
      message: { role: "assistant", content: [{ type: "text", text: "y".repeat(160 * 1024) }] },
    });
    await writeFile(
      join(chatDir, `${sessionId}.jsonl`),
      `${JSON.stringify(largeInput)}\n${JSON.stringify(largeMetadata)}\n${JSON.stringify(largeTail)}\n`,
    );

    const [session] = await listProjectSessions({ projectRoot, pilotHome });
    assert.equal(session?.summary, "Recovered title");
    assert.equal(session?.createdAt, Date.parse(NOW));
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("does not trust a trailing metadata patch as a full title snapshot", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const sessionId = "web_s_tail-patch";
    const oldMetadata = entry("session_metadata", sessionId, 1, {
      metadata: { title: "Old title" },
    });
    const filler = entry("assistant_message", sessionId, 2, {
      message: { role: "assistant", content: [{ type: "text", text: "x".repeat(160 * 1024) }] },
    });
    const newMetadata = entry("session_metadata", sessionId, 3, {
      metadata: { title: "Recovered title", firstPrompt: "p".repeat(130 * 1024) },
    });
    const trailingPatch = entry("session_metadata", sessionId, 4, {
      metadata: { aiTitle: "Later title patch" },
    });
    await writeFile(
      join(chatDir, `${sessionId}.jsonl`),
      `${JSON.stringify(oldMetadata)}\n${JSON.stringify(filler)}\n${JSON.stringify(newMetadata)}\n${JSON.stringify(trailingPatch)}\n`,
    );

    const [session] = await listProjectSessions({ projectRoot, pilotHome });
    assert.equal(session?.summary, "Recovered title");
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("uses firstPrompt from a titled tail snapshot for title search", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const sessionId = "web_s_tail-snapshot-prompt";
    const originalPrompt = "Original presentation prompt";
    const largeInput = entry("accepted_input", sessionId, 1, {
      messages: [{
        role: "user",
        content: [
          { type: "text", text: originalPrompt },
          { type: "image", source: "base64", data: "x".repeat(256 * 1024) },
        ],
      }],
    });
    const snapshot = entry("session_metadata", sessionId, 2, {
      metadata: {
        isSnapshot: true,
        aiTitle: "Titled snapshot",
        firstPrompt: originalPrompt,
        lastPrompt: originalPrompt,
      },
    });
    await writeFile(join(chatDir, `${sessionId}.jsonl`), `${JSON.stringify(largeInput)}\n${JSON.stringify(snapshot)}\n`);

    const sessions = await searchSessionsByTitle({ projectRoot, pilotHome, query: "original presentation" });
    assert.deepEqual(sessions.map((session) => session.sessionId), [sessionId]);
    assert.equal(sessions[0]?.firstPrompt, originalPrompt);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("uses a prompt-only tail snapshot without requiring a generated title", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-session-list-home-"));
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });

    const sessionId = "web_s_prompt-snapshot";
    const largeInput = entry("accepted_input", sessionId, 1, {
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "First prompt" },
          { type: "image", source: "base64", data: "x".repeat(256 * 1024) },
        ],
      }],
    });
    const snapshot = entry("session_metadata", sessionId, 2, {
      metadata: {
        isSnapshot: true,
        firstPrompt: "First prompt",
        lastPrompt: "Latest prompt",
      },
    });
    await writeFile(join(chatDir, `${sessionId}.jsonl`), `${JSON.stringify(largeInput)}\n${JSON.stringify(snapshot)}\n`);

    const [session] = await listProjectSessions({ projectRoot, pilotHome });
    assert.equal(session?.summary, "Latest prompt");
    assert.equal(session?.firstPrompt, "First prompt");
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("task transcripts stay out of ordinary lists, counts and search while remaining readable as internal history", async () => {
  const root = await mkdtemp(join(tmpdir(), 'pilotdeck-task-scope-'));
  const pilotHome = join(root, 'state'), projectRoot = join(root, 'project');
  try {
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    await mkdir(chatDir, { recursive: true });
    for (const sessionId of ['web-normal', 'cron-task-owned', 'cron:task-owned:legacy-run']) {
      if (process.platform === 'win32' && sessionId.includes(':')) continue;
      await writeFile(join(chatDir, `${sessionId}.jsonl`), [
        entry('session_metadata', sessionId, 1, { metadata: { aiTitle: 'Findable task scope' } }),
        entry('accepted_input', sessionId, 2, { messages: [{ role: 'user', content: [{ type: 'text', text: 'Findable task scope' }] }] }),
      ].map(value => JSON.stringify(value)).join('\n') + '\n');
    }
    assert.deepEqual((await listProjectSessions({ projectRoot, pilotHome })).map(item => item.sessionId), ['web-normal']);
    const search = await searchChatHistory({ projectRoot, pilotHome, query: 'Findable' });
    assert.ok(search.matches.length > 0); assert.ok(search.matches.every(match => match.sessionId === 'web-normal'));
    assert.equal((await searchSessionsByTitle({ projectRoot, pilotHome, query: 'Findable' })).some(item => item.sessionId.startsWith('cron')), false);
    assert.ok((await listProjectSessions({ projectRoot, pilotHome, includeInternal: true })).length > 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("one invalid metadata record cannot interrupt listing or hide later inputs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-metadata-recovery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  await writeFile(join(chatDir, "valid.jsonl"), JSON.stringify(entry("session_metadata", "valid", 1, {
    metadata: { title: "Valid title" },
  })));
  await writeFile(join(chatDir, "partial.jsonl"), [
    String.raw`{"type":"session_metadata","metadata":{"title":"broken\q"}}`,
    '{"type":"accepted_input","messages":[',
    JSON.stringify(entry("accepted_input", "partial", 3, {
      messages: [{ role: "user", content: [{ type: "text", text: "Recovered prompt" }] }],
    })),
  ].join("\n"));
  const sessions = await listProjectSessions(options);
  assert.deepEqual(sessions.map(item => item.summary).sort(), ["Recovered prompt", "Valid title"]);
  assert.equal((await searchSessionsByTitle({ ...options, query: "Recovered" }))[0]?.sessionId, "partial");
});

for (const size of [0, 160 * 1024]) {
  test(`session snapshots clear obsolete fields and ignore other record types (${size} bytes of filler)`, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-metadata-snapshot-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
    const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
    await mkdir(chatDir, { recursive: true });
    await writeFile(join(chatDir, "saved.jsonl"), [
      entry("session_metadata", "saved", 1, { metadata: { title: "Old title", tag: "obsolete" } }),
      entry("assistant_message", "saved", 2, { message: { content: [{ type: "text", text: "x".repeat(size) }] } }),
      entry("session_metadata", "saved", 3, { metadata: { isSnapshot: true, aiTitle: "New title", firstPrompt: "Original prompt" } }),
      entry("session_metadata", "saved", 4, { metadata: { tag: "updated" } }),
      entry("assistant_message", "saved", 5, { message: { name: "session_metadata", title: "Tool title" } }),
    ].map(value => JSON.stringify(value)).join("\r\n"));
    const [session] = await listProjectSessions(options);
    assert.equal(session.summary, "New title");
    assert.equal(session.tag, "updated");
    assert.equal(session.customTitle, undefined);
    assert.equal((await searchSessionsByTitle({ ...options, query: "Original prompt" }))[0]?.sessionId, "saved");
  });
}

test("a prompt-only snapshot supersedes an old input in the first preview window", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-latest-prompt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  await writeFile(join(chatDir, "saved.jsonl"), [
    entry("accepted_input", "saved", 1, { messages: [{ role: "user", content: [{ type: "text", text: "First" }] }] }),
    entry("accepted_input", "saved", 2, {
      messages: [{ role: "user", content: [{ type: "text", text: "Last" }, { type: "image", data: "x".repeat(160 * 1024) }] }],
    }),
    entry("session_metadata", "saved", 3, { metadata: { isSnapshot: true, firstPrompt: "First", lastPrompt: "Last" } }),
  ].map(value => JSON.stringify(value)).join("\n"));
  const [session] = await listProjectSessions(options);
  assert.equal(session.summary, "Last");
  assert.equal(session.firstPrompt, "First");
});

test("fork title search uses the branch prompt instead of the copied parent input", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-fork-prompt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  await writeFile(join(chatDir, "fork.jsonl"), [
    entry("accepted_input", "fork", 1, { messages: [{ role: "user", content: [{ type: "text", text: "Parent prompt" }] }] }),
    entry("assistant_message", "fork", 2, { message: { content: [{ type: "text", text: "x".repeat(160 * 1024) }] } }),
    entry("session_metadata", "fork", 3, { metadata: { parentSessionId: "parent", firstPrompt: "Branch prompt", title: "Fork" } }),
  ].map(item => JSON.stringify(item)).join("\n"));
  const [result] = await searchSessionsByTitle({ ...options, query: "Branch prompt" });
  assert.equal(result?.sessionId, "fork");
  assert.equal(result.firstPrompt, "Branch prompt");
});

test("session previews use the most recent prompt from either an input or metadata", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-prompt-order-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  const path = join(chatDir, "saved.jsonl");
  const input = (sequence: number, text: string) => entry("accepted_input", "saved", sequence, {
    messages: [{ role: "user", content: [{ type: "text", text }] }],
  });
  const records = [
    input(1, "Original"),
    entry("session_metadata", "saved", 2, { metadata: { isSnapshot: true, lastPrompt: "Snapshot prompt" } }),
  ];
  await writeFile(path, records.map(item => JSON.stringify(item)).join("\n"));
  assert.equal((await listProjectSessions(options))[0].summary, "Snapshot prompt");
  records.push(input(3, "Later input"));
  await writeFile(path, records.map(item => JSON.stringify(item)).join("\n"));
  assert.equal((await listProjectSessions(options))[0].summary, "Later input");
});

test("invalid records and nested metadata cannot overwrite the session creation date", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-bad-timestamp-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  await writeFile(join(chatDir, "saved.jsonl"), [
    '{"type":"accepted_input","createdAt":"2000-01-01T12:00:00Z","messages":[',
    JSON.stringify({ type: "session_metadata", metadata: { createdAt: "2001-01-01T12:00:00Z" } }),
    JSON.stringify(entry("session_metadata", "saved", 3, { metadata: { title: "Valid title" } })),
  ].join("\n"));
  const [session] = await listProjectSessions(options);
  assert.equal(session.createdAt, Date.parse(NOW));
});

test("a JSON-shaped tail fragment only counts if the preview starts at a line boundary", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-tail-fragment-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { pilotHome: join(root, "state"), projectRoot: join(root, "work") };
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  await mkdir(chatDir, { recursive: true });
  const prefix = "x".repeat(130 * 1024);
  const suffix = JSON.stringify(entry("session_metadata", "saved", 1, {
    metadata: { title: "Preview title", isSnapshot: true },
  })).padEnd(65536);
  await writeFile(join(chatDir, "broken.jsonl"), prefix + suffix);
  await writeFile(join(chatDir, "clean.jsonl"), prefix + "\n" + suffix);
  const sessions = await listProjectSessions(options);
  assert.deepEqual(sessions.map(item => item.sessionId), ["clean"]);
});
