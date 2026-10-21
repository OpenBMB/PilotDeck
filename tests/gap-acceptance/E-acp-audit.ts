import { appendFileSync } from "node:fs";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { inspect } from "node:util";

const original = InProcessGateway.prototype.submitTurn;
InProcessGateway.prototype.submitTurn = async function* (input) {
  for await (const event of original.call(this, input)) {
    if (process.env.E_ACP_GATEWAY_AUDIT) appendFileSync(process.env.E_ACP_GATEWAY_AUDIT, `${JSON.stringify(event)}\n`);
    yield event;
  }
};
const dispose = TurnRunner.prototype.dispose;
TurnRunner.prototype.dispose = async function () {
  try { await dispose.call(this); }
  catch (error) { process.stderr.write(`E-audit-dispose ${inspect(error, { depth: 12 })}\n`); throw error; }
};
const runner = TurnRunner.prototype as unknown as { maybeGenerateSessionTitle(...args: any[]): any };
const title = runner.maybeGenerateSessionTitle;
runner.maybeGenerateSessionTitle = function (...args) {
  const pending = title.apply(this, args);
  if (pending) void pending.promise.then(() => {
    if (process.env.E_ACP_GATEWAY_AUDIT) appendFileSync(process.env.E_ACP_GATEWAY_AUDIT,
      `${JSON.stringify({ type: "E_title_completed", runId: args[0].execution?.runId })}\n`);
  });
  return pending;
};
