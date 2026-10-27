import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
function source(file) {
  return ts.createSourceFile(file, readFileSync(join(cwd, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}
function line(sf, node) { return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1; }
function declaration(sf, predicate) {
  const matches = sf.statements.filter(predicate); assert.equal(matches.length, 1); return matches[0];
}
function portMethods(file, name) {
  const sf = source(file), node = declaration(sf, node => ts.isTypeAliasDeclaration(node) && node.name.text === name);
  assert.ok(ts.isTypeLiteralNode(node.type));
  return node.type.members.map(member => {
    assert.ok(ts.isMethodSignature(member)); assert.ok(ts.isIdentifier(member.name));
    return { method: member.name.text, line: line(sf, member) };
  });
}
const specifications = [
  { name: 'CronRuntime', file: 'src/cron/runtime/CronRuntime.ts', port: 'CronControlPort',
    portFile: 'src/cron/runtime/CronControlPort.ts', evidence: 'reviews/cron-gateway-controls-2920.md' },
  { name: 'CronManager', file: 'src/cron/runtime/CronManager.ts', port: 'CronControlPort',
    portFile: 'src/cron/runtime/CronControlPort.ts', evidence: 'reviews/cron-gateway-controls-2920.md' },
  { name: 'AlwaysOnRuntime', file: 'src/always-on/runtime/AlwaysOnRuntime.ts', port: 'AlwaysOnControlPort',
    portFile: 'src/always-on/protocol/AlwaysOnControlPort.ts', evidence: 'reviews/ao-gateway-controls-2950.md' },
  { name: 'AlwaysOnManager', file: 'src/always-on/runtime/AlwaysOnManager.ts', port: 'AlwaysOnControlPort',
    portFile: 'src/always-on/protocol/AlwaysOnControlPort.ts', evidence: 'reviews/ao-gateway-controls-2950.md' },
];
const rows = specifications.map(spec => {
  const sf = source(spec.file), node = declaration(sf, node => ts.isClassDeclaration(node) && node.name?.text === spec.name);
  const methods = node.members.filter(member => ts.isMethodDeclaration(member)
    && !member.modifiers?.some(modifier => [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword].includes(modifier.kind)));
  const publicMethods = methods.map(member => {
    assert.ok(ts.isIdentifier(member.name)); return { method: member.name.text, line: line(sf, member) };
  });
  const constructor = node.members.find(ts.isConstructorDeclaration); assert.ok(constructor);
  const calls = [];
  function walk(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'domainModuleAssembly') calls.push(node);
    node.forEachChild(walk);
  }
  walk(constructor); assert.equal(calls.length, 1);
  const argument = calls[0].arguments[0]; assert.ok(ts.isObjectLiteralExpression(argument));
  function property(name) {
    const property = argument.properties.find(item => ts.isPropertyAssignment(item) && item.name.getText(sf) === name);
    assert.ok(property, name); return property.initializer;
  }
  const declared = property('methods'); assert.ok(ts.isArrayLiteralExpression(declared));
  const declaredMethods = declared.elements.map(item => { assert.ok(ts.isStringLiteral(item)); return item.text; });
  const port = portMethods(spec.portFile, spec.port);
  const controlMethods = port.map(item => {
    const implementation = publicMethods.find(member => member.method === item.method); assert.ok(implementation);
    return { method: item.method, port_line: item.line, implementation_line: implementation.line,
      manifest_status: declaredMethods.includes(item.method) ? 'DECLARED' : 'OMITTED_FROM_DECLARATION',
      behavior_evidence_entry: spec.evidence, behavior_scope: 'Report entry only; inspect exact named assertions/captured candidate before reuse' };
  });
  assert.ok(existsSync(join(base, spec.evidence)));
  return { id: 'W5-3280-' + spec.name, class: spec.name, source: spec.file, class_line: line(sf, node),
    public_port: spec.port, port_source: spec.portFile, module_id: property('moduleId').getText(sf),
    declared_scope: property('scope').getText(sf), manifest_line: line(sf, calls[0]),
    declared_methods: declaredMethods, control_methods: controlMethods,
    other_public_methods: publicMethods.filter(member => !port.some(item => item.method === member.method)),
    manifest_named_evidence: spec.name.endsWith('Manager') ? 'NO_MANAGER_INVENTORY_ASSERTION_IN_REUSED_LOCAL_BO'
      : 'W5-0503-local-bo selected native manifest declaration assertion',
    classification: 'STATIC_CURRENT_SOURCE_INVENTORY_ONLY', runtime_executed: false,
    required_completeness_policy: 'Owner reconciliation open; omission is not an executed call failure',
    whole_clause_pass: false };
});
assert.equal(rows.reduce((sum, row) => sum + row.control_methods.length, 0), 18);
assert.equal(rows.reduce((sum, row) => sum + row.control_methods.filter(method => method.manifest_status === 'OMITTED_FROM_DECLARATION').length, 0), 6);
const file = join(base, 'reviews/automation-manifest-inventory-3280.jsonl'); assert.ok(!existsSync(file));
const content = rows.map(JSON.stringify).join('\n') + '\n';
const patch = '*** Begin Patch\n*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8' }));
console.log(JSON.stringify({ objects: rows.length, public_control_method_links: 18, omitted_manifest_links: 6,
  runtime_execution: false, new_green_names: 0, whole_clause_pass: false }));
