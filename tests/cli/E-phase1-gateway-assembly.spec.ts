import assert from "node:assert/strict";
import test from "node:test";
import { createLocalGateway, localGatewayAssemblyRecords } from "../../src/cli/createLocalGateway.js";
import type { CreateLocalGatewayOptions } from "../../src/cli/createLocalGateway.js";
import type { RunRegistryPort } from "../../src/gateway/run/RunRegistry.js";

test("local Gateway declarations identify its actual selected projection owners and dependencies", () => {
  const records = localGatewayAssemblyRecords({ projectRoot: "/project", pilotHome: "/home" });
  assert.deepEqual(records.map(record => record.instanceId), ["gateway:entity-store", "gateway:run-registry", "gateway:client"]);
  assert.equal(records[1]!.implementationId, "FileRunRegistry");
  assert.equal(records[1]!.state[0]!.kind, "projection");
  assert.equal(records[0]!.state[0]!.persistenceOwner, "none; bounded memory only");
  assert.deepEqual(records[2]!.requires.map(dependency => dependency.providerId), ["gateway:entity-store", "gateway:run-registry"]);
  assert.ok(records.every(record => record.observation.tracking === "incomplete"));
  assert.equal(Object.isFrozen(records[2]!.requires), true);
});

test("injected Registry selection declares only its actual Port and never invokes it during validation", () => {
  let calls = 0;
  const unused = async (): Promise<never> => { calls += 1; throw new Error("must not execute"); };
  const runRegistry: RunRegistryPort = { accept: unused, append: unused, get: unused, events: unused, markOrphansInterrupted: unused };
  const records = localGatewayAssemblyRecords({ runRegistry });
  assert.equal(calls, 0);
  assert.equal(records[1]!.implementationId, "host-selected:RunRegistryPort");
  assert.match(records[1]!.state[0]!.persistenceOwner, /durability not inferred/);
});

test("invalid selected Registry fails before boot or session resources can be created", () => {
  let bootRead = false;
  const options: CreateLocalGatewayOptions = { runRegistry: {} as RunRegistryPort };
  Object.defineProperty(options, "sessionDataPlane", { get() { bootRead = true; throw new Error("resource read"); } });
  assert.throws(() => createLocalGateway(options), /RunRegistryPort is missing accept/);
  assert.equal(bootRead, false);
});
