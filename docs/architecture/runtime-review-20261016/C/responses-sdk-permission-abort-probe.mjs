import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPilotProjectChatDir } from "../../../../src/pilot/paths.ts";
import { sanitizeSessionIdForPath } from "../../../../src/session/storage/ProjectSessionStorage.ts";

// Invoked only from the real Responses matrix after the production callback is pending.
export async function probeResponsesSdkPermissionAbort(input) {
  const {sdkRunQuery,submit,releaseSdkPermission,sdkSignals,sdkRequests,sdkPermissionCallbacks,
    sdkMessages,events,gateway,caseRoot,sessionKey,runId,providerRequests,appendWrites,
    invocationPaths,getState,permission}=input;
  const scope={projectKey:caseRoot,sessionKey,runId};
  const before={state:getState(),callbackSignalAborted:sdkSignals[0].aborted,
    pending:await gateway.listPermissions(scope),run:await gateway.runGet(scope)};
  assert.equal(before.pending.requests.length,1);
  assert.equal(providerRequests.length,1);
  assert.equal(before.state.sdkSubmitSettled,false);
  await sdkRunQuery.abort("c-responses-sdk-permission-abort");
  const immediateResult=await sdkRunQuery.result();
  await new Promise(resolve=>setTimeout(resolve,100));
  const afterAbort={state:getState(),callbackSignalAborted:sdkSignals[0].aborted,
    result:immediateResult,pending:await gateway.listPermissions(scope),run:await gateway.runGet(scope)};
  console.log(JSON.stringify({responsesSdkAbortBeforeCallbackRelease:{before,afterAbort}},null,2));
  assert.equal(afterAbort.result.status,"aborted");
  assert.equal(afterAbort.pending.requests.length,0);
  assert.equal(afterAbort.run.state,"aborted");
  assert.equal(afterAbort.state.toolCalls,0);

  // Application callback completion is explicit; no synthetic cancellation signal is injected.
  releaseSdkPermission();
  const timeout=setTimeout(()=>{sdkRunQuery.close();},10000);
  try {await submit;} finally {clearTimeout(timeout);}
  const finalResult=await sdkRunQuery.result();
  const afterCallback={state:getState(),callbackSignalAborted:sdkSignals[0].aborted,
    result:finalResult,requests:sdkRequests.filter(item=>["abort_turn","permission_decide"].includes(item.method)),
    sdkMessageTypes:[...new Set(sdkMessages.map(message=>message.type))],
    clientErrors:events.filter(event=>event.type==="client_stream_error")};
  await Promise.all(appendWrites);
  const receipts=(await Promise.all(invocationPaths.map(path=>readFile(path,"utf8"))))
    .flatMap(body=>body.trim().split("\n").filter(Boolean).map(JSON.parse));
  assert.equal(receipts.length,1);
  assert.equal(providerRequests.length,1);
  assert.equal(providerRequests[0].response,receipts[0].responseBody);
  assert.deepEqual(JSON.parse(providerRequests[0].body),JSON.parse(receipts[0].requestBody));
  const frames=receipts[0].responseBody.split("\n").filter(line=>line.startsWith("data:")&&line.slice(5).trim()!=="[DONE]")
    .map(line=>JSON.parse(line.slice(5).trim()));
  const usage=frames.find(frame=>frame.type==="response.completed").response.usage;
  const statsPath=join(caseRoot,"router","stats.jsonl");
  const statsText=await readFile(statsPath,"utf8"),stats=statsText.trim().split("\n").map(JSON.parse);
  assert.equal(stats.length,1);
  assert.equal(stats[0].usage.totalTokens,usage.total_tokens);
  const usageSnapshot=await gateway.usageSnapshot(scope),models=await gateway.modelUsageSnapshot(scope);
  assert.equal(usageSnapshot.aggregate.totalInputTokens,usage.input_tokens);
  assert.equal(usageSnapshot.aggregate.totalOutputTokens,usage.output_tokens);
  assert.equal(models.models[0].totalTokens,usage.total_tokens);
  const transcriptPath=join(getPilotProjectChatDir(caseRoot,caseRoot),`${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
  const source=`
    import {readFile} from "node:fs/promises";
    import {readTranscript} from "./src/session/transcript/TranscriptReader.ts";
    import {replayTranscriptEntries} from "./src/session/transcript/TranscriptReplay.ts";
    import {SessionAgentLoopOperationLedger} from "./src/agent/modules/transport/sessionOperationLedger.ts";
    const path=process.argv[1],before=await readFile(path,"utf8"),history=await readTranscript(path);
    const replay=replayTranscriptEntries(history.entries);
    const started=history.entries.find(entry=>entry.type==="agent_loop_operation_started");
    let writes=0;
    const ledger=new SessionAgentLoopOperationLedger({sessionId:started.sessionId,restoredEntries:history.entries,
      transcript:{recordSessionEvent(){writes++;throw Error("read-only ledger");}}});
    const recovery=await ledger.recover(started);
    const blocks=history.entries.flatMap(entry=>(entry.message?.content??[])
      .filter(block=>["tool_call","tool_result"].includes(block.type))
      .map(block=>({sequence:entry.sequence,type:block.type,id:block.id,toolCallId:block.toolCallId,isError:block.isError,
        receiptId:entry.runtimeCommit?.receiptId,commitOperationId:entry.runtimeCommit?.operationId})));
    console.log(JSON.stringify({pid:process.pid,entries:history.entries.length,diagnostics:history.diagnostics,
      replayDiagnostics:replay.diagnostics,replayUsage:replay.usage,
      modelUsage:history.entries.filter(entry=>entry.type==="model_stream_event"&&entry.event.type==="usage").map(entry=>entry.event.usage),
      results:history.entries.filter(entry=>entry.type==="turn_result").map(entry=>({type:entry.result.type,usage:entry.result.usage,turns:entry.result.turns})),
      recovery:{state:recovery?.state,outcome:recovery?.resolution?.outcome,usage:recovery?.resolution?.result?.usage},
      blocks,writes,fileUnchanged:before===await readFile(path,"utf8")}));
  `;
  const child=spawn(process.execPath,["--import","tsx","--input-type=module","-e",source,transcriptPath],
    {cwd:process.cwd(),stdio:["ignore","pipe","pipe"]});
  const exited=new Promise((resolve,reject)=>{child.once("error",reject);child.once("close",resolve);});
  let stdout="",stderr="";
  child.stdout.on("data",chunk=>{stdout+=String(chunk);});
  child.stderr.on("data",chunk=>{stderr+=String(chunk);});
  const timer=setTimeout(()=>child.kill("SIGKILL"),30000);
  let code;try{code=await exited;}finally{clearTimeout(timer);}
  assert.equal(code,0,stderr);
  const cold=JSON.parse(stdout);
  assert.equal(cold.fileUnchanged,true);
  assert.equal(cold.writes,0);
  assert.equal(cold.modelUsage[0].totalTokens,usage.total_tokens);
  const run=await gateway.runGet(scope);
  assert.deepEqual(run,afterAbort.run);
  assert.equal(getState().toolCalls,0);
  assert.equal(await readFile(statsPath,"utf8"),statsText);
  const late=await gateway.permissionDecide({sessionKey,requestId:permission.requestId,decision:"allow"});
  assert.deepEqual(late,{delivered:false});
  const observation={before,afterAbort,afterCallback,callbacks:sdkPermissionCallbacks,
    usage,receipt:{requestLogId:receipts[0].requestLogId,requestId:receipts[0].requestId,
      logicalCallId:receipts[0].logicalCallId,attempt:receipts[0].attempt,outcome:receipts[0].outcome,
      responseComplete:receipts[0].responseComplete,accountingKeys:Object.keys(receipts[0]).filter(key=>/usage|cost|settle/i.test(key))},
    stats:stats.map(record=>({invocationId:record.invocationId,attemptId:record.attemptId,status:record.status,
      usageSource:record.usageSource,usage:record.usage,cost:record.cost,costSource:record.costSource})),
    publicUsage:usageSnapshot,models,cold,late,providerPosts:providerRequests.length,runUnchangedAfterCallback:true};
  console.log(JSON.stringify({responsesSdkAbortObservation:observation},null,2));
  return observation;
}
