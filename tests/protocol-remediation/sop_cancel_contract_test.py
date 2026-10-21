"""Independent cancellation contract checks against the original SQLite owner."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from staffdeck_sop_core import SopCoreError, SopDefinition
from staffdeck_sop_runtime.execution_v4 import ExecutionService
from staffdeck_sop_runtime.storage import SqliteStore


class SopCancelContractTest(unittest.TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory(prefix="sop-cancel-contract-")
        self.store = SqliteStore(Path(self.directory.name) / "runtime.sqlite")
        self.store.put(SopDefinition.from_value({
            "schema": "sop.definition/v4", "skill_id": "leaf", "version": "1",
            "start_node_id": "work", "terminal_node_ids": ["work"],
            "nodes": [{"node_id": "work"}], "edges": [],
        }))
        self.clock = 1000
        self.service = ExecutionService(self.store, now=lambda: self.clock)
        self.run_id = self.service.start("project", {
            "requestId": "start", "sopId": "leaf", "version": "1", "input": {},
        })["runId"]
        self.call = self.service.claim("original-worker")[0]

    def tearDown(self):
        self.store.close()
        self.directory.cleanup()

    def test_cancel_waits_for_original_worker_receipt(self):
        cancelled = self.service.cancel("project", self.run_id, {"requestId": "cancel"})
        self.assertNotIn(cancelled["status"], {"cancelled", "completed", "failed"})
        self.assertTrue(cancelled["cancelRequested"])
        heartbeat = self.service.heartbeat(self.call["id"], self.call["lease"]["token"])
        self.assertTrue(heartbeat["cancelRequested"])
        self.assertEqual(self.service.claim("replacement-worker"), [])
        body = {"requestId": "original-result", "leaseToken": self.call["lease"]["token"],
                "status": "completed", "output": {"confirmed_effect": True}}
        self.service.submit(self.call["id"], body)
        persisted = self.service.get("calls", self.call["id"])
        self.assertEqual(persisted["result"]["output"], {"confirmed_effect": True})
        self.assertEqual(self.service.status("project", self.run_id)["status"], "cancelled")
        self.assertEqual(self.service.submit(self.call["id"], body), {"accepted": True})
        self.assertEqual(self.service.claim("replacement-worker"), [])

    def test_cancelled_worker_without_receipt_stays_unknown_and_cannot_retry(self):
        self.service.cancel("project", self.run_id, {"requestId": "cancel"})
        self.clock += 61
        self.assertEqual(self.service.claim("replacement-worker"), [])
        self.assertEqual(self.service.get("calls", self.call["id"])["status"], "result_unknown")
        with self.assertRaises(SopCoreError):
            self.service.retry("project", self.run_id, {
                "requestId": "retry", "callIds": [self.call["id"]],
            })
        with self.assertRaises(SopCoreError):
            self.service.submit(self.call["id"], {
                "requestId": "forged-result", "leaseToken": "other-worker-token",
                "status": "completed",
            })
        body = {"requestId": "late-original-result", "leaseToken": self.call["lease"]["token"],
                "status": "completed", "output": {"reconciled_effect": True}}
        self.service.submit(self.call["id"], body)
        persisted = self.service.get("calls", self.call["id"])
        self.assertEqual(persisted["result"]["output"], {"reconciled_effect": True})
        self.assertEqual(self.service.status("project", self.run_id)["status"], "cancelled")
        self.assertEqual(self.service.claim("replacement-worker"), [])

    def test_original_receipt_after_expiry_does_not_depend_on_replacement_poll(self):
        self.service.cancel("project", self.run_id, {"requestId": "cancel"})
        self.clock += 61
        self.service.submit(self.call["id"], {
            "requestId": "original-receipt", "leaseToken": self.call["lease"]["token"],
            "status": "completed", "output": {"effect": "confirmed-before-expiry-sweep"},
        })
        self.assertEqual(self.service.get("calls", self.call["id"])["result"]["output"],
                         {"effect": "confirmed-before-expiry-sweep"})
        self.assertEqual(self.service.status("project", self.run_id)["status"], "cancelled")

    def test_cancelled_run_keeps_waiting_for_all_original_workers(self):
        parallel = self.service.start("project", {
            "requestId": "parallel-start", "sopId": "leaf", "version": "1", "concurrency": 2,
            "items": [{"itemKey": "a", "input": {}}, {"itemKey": "b", "input": {}}],
        })["runId"]
        workers = self.service.claim("parallel-worker", 2)
        self.assertEqual(len(workers), 2)
        self.service.cancel("project", parallel, {"requestId": "parallel-cancel"})
        self.service.submit(workers[0]["id"], {
            "requestId": "first-confirmed", "leaseToken": workers[0]["lease"]["token"],
            "status": "completed", "output": {"effect": "a"},
        })
        self.assertEqual(self.service.status("project", parallel)["status"], "running")
        self.service.submit(workers[1]["id"], {
            "requestId": "second-unknown", "leaseToken": workers[1]["lease"]["token"],
            "status": "result_unknown",
        })
        self.assertEqual(self.service.status("project", parallel)["status"], "result_unknown")
        self.assertEqual(self.service.claim("replacement-worker"), [])


if __name__ == "__main__":
    unittest.main()
