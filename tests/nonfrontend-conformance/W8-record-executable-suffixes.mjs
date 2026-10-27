import { readFileSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const report = 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-ipc-retry-0503.md';
const ledger = resolve(source, 'docs/plan/nonfrontend-conformance/W8/remediation/remaining-actions.jsonl');
const rows = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
const selected = new Map([
  ['desktop/MAN/target-contract', 'Real Electron wrapper resource/process lifecycle suffixes; full W1/W6 production assembly remains open'],
  ['desktop/TYPES/target-contract', 'Real current preload/main legal, malformed, unknown-field and error IPC; complete method/command compatibility remains open'],
  ['desktop/LIFE/external-profile', 'startup/quit/stop-failure/slow-quit/shutdown/update recovery plus tray/fullscreen suffixes; normal minimize failed'],
  ['desktop/PERSIST/external-profile', 'Private real Electron profile preserved appearance across two launches; native selection memory/full product unproved'],
  ['desktop/CONF/external-profile', 'Real preload IPC valid/invalid appearance and picker; separate actual native cancel/select with Chromium File name/content checked'],
  ['desktop/UNI-08/external-profile', 'Owned fixture runtime/task/gateway stopped; updater recovery exercised without real install'],
  ['desktop/RUNTIME/question/W6-RQ-002', 'New isolated retry script30/30 with API stubs; actual workflow/publish unproved'],
  ['desktop/UNI-03/question/W6-RQ-002', 'New isolated retry script30/30: eligibility, live-state recheck, one retry, no later attempt'],
  ['desktop/UNI-06/question/W6-RQ-002', 'New isolated retry script30/30: API errors propagate; publication failure declines rerun'],
]);
const web = ['LIFE', 'PERSIST', 'CONF', 'RUNTIME', 'UNI-08'].map(clause => `web-host/${clause}/external-profile`);
let webUpdated = 0;
let runtimeUpdated = 0;
let releaseUpdated = 0;
let pickerUpdated = 0;
let desktopBackendUpdated = 0;
let desktopConfigUpdated = 0;
const updated = [];
for (const row of rows) {
  for (const facet of row.deferred_actions) {
    if (['desktop/CONF/external-profile', 'desktop/LIFE/external-profile', 'desktop/RUNTIME/external-profile', 'desktop/UNI-08/external-profile'].includes(facet.id)) {
      facet.desktop_startup_configuration_0625 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-startup-configuration-0625.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-real-backend-20261025-startup-order-retry-regression/PilotDeck',
        startup_candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-real-backend-20261025-configuration-startup-recovery-fixed-r2/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_MACOS_DEVELOPMENT_BACKEND_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-desktop-startup-42-1430.md',
        evidence: 'Original missed edit and intermediate expected-stop error failures;subscribe before ready and retired launch catch guard;startup recovery and retry regression both exit0/modelRequests0/all3 scopes removed/source1734 equal',
        limits: 'Selected startup edit plus ordered retry only;no concurrent edit/session/provider/full UI/installed/Linux proof', parent_acceptance: 0,
      };
      facet.desktop_configuration_recovery_0615 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-configuration-recovery-0615.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-real-backend-20261025-configuration-recovery/PilotDeck',
        status: 'AUTHOR_BOUNDED_PENDING_REVIEW_FACET_UNPASSED',
        evidence: 'Actual external malformed private edit stops Gateway/scope while Web200;retry409 no replacement;restored bytes one replacement health/IPC ready;quit0/all3 scopes removed/modelRequests0/source1734 equal',
        limits: 'One ready-invalid-ready transition after confirmed stop;no concurrent edit/session/provider/full UI/installed/Linux proof', parent_acceptance: 0,
      };
      desktopConfigUpdated++;
    }
    if (['desktop/MAN/target-contract', 'desktop/LIFE/external-profile', 'desktop/RUNTIME/external-profile', 'desktop/UNI-08/external-profile'].includes(facet.id)) {
      facet.real_desktop_backend_0601 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-real-backend-0601.md',
        retry_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-gateway-retry-0607.md',
        startup_configuration_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/desktop-startup-configuration-0625.md',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-desktop-startup-42-1430.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-real-backend-20261025-startup-order-retry-regression/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_MACOS_DEVELOPMENT_BACKEND_FACET_UNPASSED',
        evidence: 'Actual Electron main/preload and Node22 Web/Gateway;verified worker exit/error/retry202/one replacement ready;ready-transition admission;quit exit0/all3 cumulative scopes removed/listeners unavailable,modelRequests0;1734 source files equal',
        limits: 'Development source-loader profile, external installed dependencies/SQLite12.11.1;no frontend dist/Vite renderer page fails;not complete UI/installed/Linux acceptance', parent_acceptance: 0,
      };
      desktopBackendUpdated++;
    }
    if (['web-host/LIFE/external-profile', 'web-host/RUNTIME/external-profile', 'web-host/UNI-08/external-profile'].includes(facet.id)) {
      facet.linux_critical_sdk_0708 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/linux-critical-sdk-0708.md',
        critical_candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-critical-web-20261025/PilotDeck',
        built_sdk_candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-sdk-built-20261025/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_LINUX_CRITICAL_AND_FRESH_SDK_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-linux-critical-sdk-46-1525.md',
        independent: 'Separate immutable critical SIGTERM and fresh generator+tsc lifecycle reruns;runner0/model0/scopes removed/ports rebound;no findings',
        evidence: 'Critical owned Web worker SIGTERM makes supervisor exit0/Gateway stop/all2 scopes absent;separate fresh SDK generator+tsc0 then actual Gateway retry/all3 scopes absent;both listeners unavailable/TCP rebound/model0',
        limits: 'Separate source-loader candidates/external dependencies;no full SDK/browser/native/installed/resource/release acceptance', parent_acceptance: 0,
      };
      facet.linux_supervisor_0701 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/linux-supervisor-0701.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-supervisor-20261025-r2/PilotDeck',
        remote: '/data2/liyishan/w8-nonfrontend-linux-supervisor-20261025-0655-r2/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_LINUX_SUPERVISOR_COPIED_DIST_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-linux-supervisor-45-1525.md',
        independent: 'Actual verified Gateway worker SIGTERM/retry202/one replacement/supervisor0/all3 scopes absent/ports rebound/model0;copied SDK dist only;no findings',
        evidence: 'Actual Linux Web/Gateway ready;verified owned worker SIGTERM/error/retry202/exactly one replacement;exit0/all3 scopes removed/HTTP unavailable/TCP rebound/model0/source1706 equal before-after',
        limits: 'Source loader and existing external dependencies/copied SDK dist;no SDK build consistency/browser/native/installed/session/full-resource acceptance', parent_acceptance: 0,
      };
      facet.actual_gateway_suffix_0525 = { report: 'docs/plan/nonfrontend-conformance/W8/remediation/runtime-picker-release-0525.md',
        status: 'REVIEW_PASS_BOUNDED_RETAINED_SUPERVISOR_EVIDENCE_FACET_UNPASSED', evidence: 'Actual Node22 Web/Gateway ready, owned worker exit/error, retry202/second ready, supervisor exit0, listener/guardian/scope removal, modelRequests0',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-runtime-release-39-1405.md', review_limit: 'Retained supervisor inputs/logs/source reviewed;no independent supervisor launch', parent_acceptance: 0 };
    }
    if (['web-host/EXT/target-contract', 'web-host/RUNTIME/external-profile', 'web-host/UNI-08/external-profile'].includes(facet.id)) {
      facet.native_delete_split_all_2323 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/native-delete-split-all-2323.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/native-delete-20261025-split-all-final/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_NATIVE_DELETION_SEVEN_SCENES',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-native-delete-54-2330.md',
        independent_receipt: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-native-delete-54-2330-receipt.json',
        evidence: 'One frozen1615-input cross-process tree;success+held200/root-stale-config-stop-lostACK503;owner stages/fences/later admission correct;original plugins once/absent/ports rebound/model0',
        remaining: 'W7 exact54 seven scenes verified;W4 R72 safe refusal/validated factory verified with no-factory cancellation unknown compatibility limit. Conditional owner matrix/unified source binding remains;no generic missing-provider or cross-process prerequisite.',
        owner_successor_intake: 'docs/plan/nonfrontend-conformance/W8/remediation/owner-successor-intake-2327.md',
        owner_source_binding: 'Runtime42568/Registry19962/plugin protocol1823 bytes equal W5 repair B;W8 deletion scenes do not cover cancelled builtin reconstruction', parent_acceptance: 0,
      };
      facet.native_delete_split_negative_2320 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/native-delete-split-negative-2320.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/native-delete-20261025-split-negative-fixed/PilotDeck',
        status: 'AUTHOR_CROSS_PROCESS_NEGATIVES_2_OF_2_PENDING_REVIEW_FACET_UNPASSED',
        evidence: 'Root mismatch503 preserves source/config/plugin service;dropped finish ACK503 leaves Web gateway_released/result_unknown despite actual Gateway released;later management refused;1615 unchanged inputs/model0/natural cleanup',
        remaining: 'W7 exact candidate review;W4 owner disposition;other cross-process faults/custom host/SDK/native/full-resource coverage not inferred', parent_acceptance: 0,
      };
      facet.native_delete_split_2317 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/native-delete-split-2317.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/native-delete-20261025-split-configured/PilotDeck',
        status: 'AUTHOR_SEPARATE_GATEWAY_PROCESS_2_OF_2_PENDING_REVIEW_FACET_UNPASSED',
        evidence: 'Distinct Web/Gateway/plugin processes;actual HTTP/shared bridge/authenticated WS/provider/PluginRuntime/helper;success+held-success200;source1615 equal;Gateway natural0/plugin once/ports rebound/model0',
        remaining: 'W7 exact candidate review;W4 owner disposition;cross-process negatives/custom host/SDK/native/release/full-resource coverage not inferred', parent_acceptance: 0,
      };
      facet.native_delete_2309 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/native-delete-2309.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/native-delete-20261025-final/PilotDeck',
        status: 'AUTHOR_REAL_NATIVE_DELETE_7_OF_7_PENDING_REVIEW_FACET_UNPASSED',
        evidence: 'Same frozen1612 inputs:actual HTTP/shared bridge/authenticated WS/native provider/PluginRuntime/original subprocess;success and held-success200;root/stale/config/stop/lostACK503;original plugin absent/exit once/port rebound/model0',
        remaining: 'W7 exact final candidate review;W4 original-owner independent disposition;separate Gateway process/custom host/SDK/OS/refusal/full-resource coverage not inferred', parent_acceptance: 0,
      };
      facet.plugin_participant_1633 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-participant-1633.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-participant-20261025-r3/PilotDeck',
        status: 'AUTHOR_LOCAL_PARTICIPANT_PENDING_REVIEW_AND_W6_CONTRACT_FACET_UNPASSED',
        evidence: 'Real local participant5/5:private PILOT_HOME/actual subprocess+config/files/durable incomplete fence;separate actual wire refusal1/1 and route fixtures20/20;1612 equal inputs',
        remaining: 'Precise W6 original-owner/managed-root receipt interface and real coverage provider;W4 R70 successor independent disposition;no real permitted deletion', parent_acceptance: 0,
      };
      facet.plugin_deletion_consumer_0739 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-deletion-consumer-0739.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-deletion-consumer-20261025/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_DELETION_CONSUMER_REFUSAL_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-plugin-consumer-49-1555.md',
        independent: 'Actual wire1/1 unknown503/files-config preserved/contributions usable/disposer0/finish not invoked/model0;separate VM20/20 controls;no real successful deletion',
        evidence: 'Actual shared bridge/WS/local Gateway unknown coverage refusal1/1;actual-route VM resource controls20/20;1593 frozen inputs equal',
        remaining: 'W5 original-owner R70 repair and W6 production complete coverage remain pending;real permitted deletion unproved;W7 consumer review delivered with no findings', parent_acceptance: 0,
      };
      facet.plugin_predelete_gateway_0637 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-predelete-gateway-0637.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-delete-drain-20261025-final/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_PREDELETE_REFUSAL_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-predelete-gateway-43-1505.md',
        independent: 'final8/8;separate wire1/1;two actual bridge connection/auth refusals preserve callable server;author23 controls not rerun',
        evidence: 'DELETE invokes original shared Gateway before mutation;real held contribution HTTP8/8 and real shared bridge wire1/1;unknown returns503 preserves files/config/server;controls23/23',
        remaining: 'Historical request43 candidate remains refusal-only;current begin/finish consumer recorded separately;complete original-owner coverage and real permitted deletion unproved', parent_acceptance: 0,
      };
      facet.plugin_runtime_owner_0538 = { report: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-runtime-owner-0538.md',
        status: 'REVIEW_PASS_BOUNDED_UNKNOWN_ACTIVATION_RESPONSE_FACET_UNPASSED', evidence: 'Actual Web HTTP/process ownership and unknown;install/update startup unknown now503/success:false with published files and unknown activation;activation-unknown-fixed24/24 author, W7 independent2/2 unknown cases',
        independent_rereview: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-activation-unknown-40-1430.md',
        review40: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-plugin-runtime-owner-40-1405.md;independent startup12/12 and stop2/2 separate;P2 unknown activation finding ADDRESSED_BOUNDED by1430 rereview',
        finding_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/w7-activation-unknown-0612.md',
        startup_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-startup-retirement-0550.md',
        stop_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/plugin-stop-unknown-0555.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-activation-unknown-fixed/PilotDeck',
        limits: 'Optional Web plugin subprocess owner only; no automatic unknown reconciliation or W5/W6 contribution drain acceptance', parent_acceptance: 0 };
      runtimeUpdated++;
    }
    if (facet.id === 'desktop/PERSIST/external-profile') {
      facet.native_directory_memory_0525 = { report: 'docs/plan/nonfrontend-conformance/W8/remediation/runtime-picker-release-0525.md',
        status: 'AUTHOR_BOUNDED_RECORDED_FACET_UNPASSED', evidence: 'Actual select/reopen/cancel plus second native defaultPath equals selected private directory',
        limits: 'Process-local memory, not cross-launch directory persistence', parent_acceptance: 0 };
      pickerUpdated++;
    }
    if (['desktop/CONF/question/W6-RQ-002', 'desktop/CODE/question/W6-RQ-002'].includes(facet.id)) {
      facet.sdk_release_path_0525 = { report: 'docs/plan/nonfrontend-conformance/W8/remediation/runtime-picker-release-0525.md',
        status: 'REVIEW_PASS_BOUNDED_SDK_DETECTOR_FACET_UNPASSED', evidence: 'Detector includes consumed workspace SDK;W7 independent equal4-file copy VM Git/FS stubs3/3;no real Git/CI/publication',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-runtime-release-39-1405.md', parent_acceptance: 0 };
      releaseUpdated++;
    }
    if (web.includes(facet.id)) {
      if (['web-host/LIFE/external-profile', 'web-host/RUNTIME/external-profile', 'web-host/UNI-08/external-profile'].includes(facet.id)) {
        facet.websocket_close_0728 = {
          report: 'docs/plan/nonfrontend-conformance/W8/remediation/websocket-close-barrier-0728.md',
          candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-websocket-close-20261025-fixed/PilotDeck',
          status: 'REVIEW_PASS_BOUNDED_WEBSOCKET_CLOSE_FACET_UNPASSED',
          independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-websocket-close-48-1555.md',
          independent: 'Actual Linux HTTP101 raw peer sends no close ACK;5298ms/Web0/socket closed/plugin once/owner empty/ports rebound/model0;1706 equal inputs',
          limits: 'Selected no-ACK close only;47 cleanup error controls reused;no actual OS refusal/full-resource/installed/native acceptance', parent_acceptance: 0,
        };
        facet.web_cleanup_0717 = {
          report: 'docs/plan/nonfrontend-conformance/W8/remediation/web-cleanup-review-0717.md',
          candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/web-cleanup-20261025-fixed-r2/PilotDeck',
          status: 'REVIEW_PASS_BOUNDED_WEB_CLEANUP_FACET_UNPASSED',
          independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-web-cleanup-47-1525.md',
          independent: 'VM6/6 plus fresh Linux late-failure Web1/ready-restart Web0;actual plugins exit once/owner empty/ports rebound/model0;no findings',
          actual_linux_followup: 'docs/plan/nonfrontend-conformance/W8/remediation/linux-active-plugin-cleanup-0722.md',
          actual_linux_candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-active-plugin-cleanup-20261025-r2/PilotDeck',
          actual_linux_evidence: 'Final production:source-load late failure after real plugin HTTP/identity verification exits1/plugin once/owner clear;unmodified same-profile ready restart exits0;both listeners unavailable/TCP rebound/model0/source1706 equal',
          evidence: 'VM actual startServer resource fixtures red0/4;final6/6 cleanup/error/exitCode/cancel;separate intermediate actual Linux persistence/restart/exit0/model0',
          limits: 'Actual one-plugin late failure uses explicit source-load insertion;other negative cleanup branches VM only;no full-resource/native/installed acceptance', parent_acceptance: 0,
        };
      }
      facet.linux_web_backend_0651 = {
        report: 'docs/plan/nonfrontend-conformance/W8/remediation/linux-web-backend-0651.md',
        candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/linux-web-20261025-r3/PilotDeck',
        remote: '/data2/liyishan/w8-nonfrontend-linux-web-20261025-0640-r3/PilotDeck',
        status: 'REVIEW_PASS_BOUNDED_LINUX_WEB_BACKEND_FACET_UNPASSED',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-linux-web-44-1505.md',
        independent: 'Fresh Linux write/cold-read exact HTTP/disk permissions JSON;separate auth.db initialized;both exit0/HTTP unavailable/TCP rebound/source1703 equal/model0;first W7 path-oracle failure retained',
        evidence: 'Two actual Linux Node22 launches;exact normalized permission JSON survives restart;malformed YAML400;exit0/HTTP unavailable/TCP rebound;model0/source1703 equal before-after',
        limits: 'Existing external SQLite12.10.0/AJV8/formats private links;no Gateway/browser/native/installed/full-resource proof', parent_acceptance: 0,
      };
      facet.real_web_suffix_0513 = { report: 'docs/plan/nonfrontend-conformance/W8/remediation/real-web-node22-0513.md',
        status: 'REVIEW_PASS_BOUNDED_MACOS_BACKEND_PROFILE_FACET_UNPASSED', evidence: 'W7 independent fresh backend write/cold-read: exact normalized permission JSON, malformed YAML400, both exit0/HTTP unavailable/TCP rebound; author modules30/30 separate',
        independent_review: 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-real-web-node22-38-1325.md',
        dependency: 'Existing installed alternate SQLite12.11.1 via private links; external dependencies, not workspace closure',
        remaining: 'Selected Linux/browser/native/Gateway/full resource scope unproved', parent_acceptance: 0 };
      webUpdated++;
    }
    if (!selected.has(facet.id)) continue;
    facet.executable_suffix_0503 = { report, evidence: selected.get(facet.id), status: 'AUTHOR_BOUNDED_RECORDED_FACET_UNPASSED',
      independent_review: 'Not yet reviewed', supersedes: 'Earlier absent-Electron/IPC/source-only-retry prerequisite only within selected suffix', parent_acceptance: 0 };
    updated.push(facet.id);
  }
}
if (updated.length !== selected.size || webUpdated !== 5 || runtimeUpdated !== 3 || releaseUpdated !== 2 || pickerUpdated !== 1 || desktopBackendUpdated !== 4 || desktopConfigUpdated !== 4) throw new Error('Missing exact facet IDs');
const facets = rows.flatMap(row => [...row.covered_receipts, ...row.unlinked_local_actions, ...row.deferred_actions]);
if (rows.length !== 38 || facets.length !== 105 || new Set(facets.map(facet => facet.id)).size !== 105
  || rows.reduce((count, row) => count + row.deferred_actions.length, 0) !== 25) throw new Error('Ledger count changed');
writeFileSync(ledger, `${rows.map(row => JSON.stringify(row)).join('\n')}\n`);
console.log(JSON.stringify({ rows: rows.length, facets: facets.length, deferred: 25, updated, report }));
