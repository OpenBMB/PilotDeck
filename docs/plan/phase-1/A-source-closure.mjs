import { readFileSync, writeFileSync } from "node:fs";

// Preserve every associated source row; do not rewrite its original status.
const source = readFileSync("docs/plan/phase-0-work-items.md", "utf8");
const mapping = new Map();
function group(prefix, numbers, atoms) {
  for (const number of numbers.split(" ")) mapping.set(`src-${prefix}-${number}`, atoms);
}
group("a-coverage", "32 96", "P5");
group("a-coverage", "33 35 36 37 92", "I1");
group("a-coverage", "45", "I1/C2");
group("a-coverage", "47", "S1/S2");
group("a-coverage", "48 98", "C3/C4");
group("a-coverage", "49", "C1/S6");
group("a-coverage", "50", "S4/P1/P2/P3/P5");
group("a-coverage", "54 102 123", "S1/S2/P4/H5");
group("a-coverage", "55", "I3/P4");
group("a-coverage", "56", "P4/H5");
group("a-coverage", "99", "C1/C3/C4");
group("a-coverage", "103", "S6");
group("a-coverage", "105", "I3/P4/H5");
group("a-coverage", "114", "I1/I3/S1/S2/P4");
group("a-coverage", "117", "S4/S7/P1/P3/P5");
group("a-coverage", "118", "I1/I3/P4/H5");
group("a-conformance-review", "19 22", "I1/I3");
group("a-conformance-review", "21", "S4/P3");
group("a-conformance-review", "23 58 127 189", "I1/C1/C3/C4/H4");
group("a-conformance-review", "25", "C1/C2/C4/S1/S6/H5");
group("a-conformance-review", "30", "I1/C1/P4/H5");
group("a-conformance-review", "31", "S7");
group("a-conformance-review", "33 83 96 116", "S1/S2/P4/H5");
group("a-conformance-review", "35", "S4/P1/P2");
group("a-conformance-review", "36 126", "S3/S4/S5/S7");
group("a-conformance-review", "39", "C2/C4/S6");
group("a-conformance-review", "41", "S4/S6");
group("a-conformance-review", "44", "P1/P2/P3/P5");
group("a-conformance-review", "45", "H6/H7");
group("a-conformance-review", "55 123", "I1");
group("a-conformance-review", "65 75", "I1/C1/C2/C4/P5");
group("a-conformance-review", "76", "I2/C1/C2");
group("a-conformance-review", "80", "S1/S4/S6");
group("a-conformance-review", "81", "S4/P1/P3");
group("a-conformance-review", "84", "P1/P2");
group("a-conformance-review", "98", "I2");
group("a-conformance-review", "103", "I3");
group("a-conformance-review", "104", "C1/S4");
group("a-conformance-review", "105 129 148", "I3/P4/H5");
group("a-conformance-review", "107", "S3");
group("a-conformance-review", "108", "C1/C3/C4");
group("a-conformance-review", "111", "S5");
group("a-conformance-review", "122", "I1/I2/S1");
group("a-conformance-review", "125", "C1/C5/S4/P1/P2/P3");
group("a-conformance-review", "141", "C1/C2");
group("a-conformance-review", "190", "P5");
group("b-coverage", "98 183 184 209", "C1/C3/C4");
group("b-coverage", "127", "C1/C2/S6");
group("b-coverage", "156", "C3/C4");
group("b-coverage", "177", "I1");
group("b-coverage", "199", "C1/C4/S1");
group("b-coverage", "202", "S4/P3");
group("b-coverage", "211", "S1/S2/S4/S6");
group("c-coverage", "27 30 67", "H1/H2/H3/H4/H5/H6/H7/H8");
group("c-coverage", "33 35 55 72 129", "P5");
group("c-coverage", "56", "H6/H7");
group("d-coverage", "53 73 82 88 93 97 121 123 140 141", "C1/C2/C3/C4");

const escape = text => text.replaceAll("|", "\\|");
const rows = [];
const counts = {};
for (const block of source.split(/(?=<a id="src-)/)) {
  const id = block.match(/^<a id="([^"]+)/)?.[1];
  if (!id) continue;
  const heading = block.split("\n")[1];
  const tasks = [...new Set(heading.match(/P0-(?:01|02|03|04|18)/g) ?? [])];
  if (!tasks.length) continue;
  const atoms = mapping.get(id);
  if (!atoms) throw new Error(`Missing source mapping: ${id}`);
  const original = block.split("\n").find(line => line.includes("原行："))?.replace(/^\s*- 原行：/, "");
  if (!original) throw new Error(`Missing original source: ${id}`);
  const crossOwner = id.startsWith("src-a-")
    ? "仅本行所列P0-01–04/18子义；其他包/全矩阵限制保留，见对应原子表末列。"
    : id.startsWith("src-b-") ? "A候选/持久确认已交；B Context/配对/补偿及E传输原门禁仍由原owner合并，不认证整行。"
    : id.startsWith("src-c-") ? "A原settlement/宿主/投影已交；C attempt/计价/retry/provider、E协商/公开入口证据分别合并，不认证全provider或整行。"
    : "A原批次/recordKind/receipt已交；D执行/文件/权限与B补偿互斥、E取消传输共同边由原owner合并，不认证整行。";
  rows.push(`| [${id}](../phase-0-work-items.md#${id}) | ${tasks.join(", ")} | ${escape(original)} | ${atoms} | ${crossOwner} |`);
  const owner = id.split("-")[1].toUpperCase();
  counts[owner] = (counts[owner] ?? 0) + 1;
}
const body = ["# A Source-Row Closure Map", "", "2026-10-20。原phase-0附录中映射P0-01–04/18的95条关联来源逐行保留，原四态/适用前提不改。Implementation与当前证据准确入口为[A.md当前原子表](A.md#2026-10-20-阶段1恢复推进后的a当前原子表)的I/C/S/P/H编号。表中的编号同时引用该原子行实现入口、当前证据和末列精确限制，不以一个包名或另一个故障绿项覆盖来源行。该表是来源合并索引，不是95个缺陷或95条通过。", "",
  "历史A审查发现的artifact/fork文件/插件state/通用entity/trace完整性等其他任务保持原P0-19–32归属，不随关联表提前实施。B/D/E共同边只登记A贡献，仍由协调消费各原owner当前证据。", "",
  "| 原来源 | 本次承接 | 原行（原状态/限定保留） | A当前原子表编号 | 精确剩余/交接 |", "| --- | --- | --- | --- | --- |", ...rows, ""];
writeFileSync("docs/plan/phase-1/A-source-closure.generated.md", body.join("\n"));
process.stdout.write(JSON.stringify({ sourceRows: rows.length, bySourceGroup: counts, missingMappings: 0 }) + "\n");
