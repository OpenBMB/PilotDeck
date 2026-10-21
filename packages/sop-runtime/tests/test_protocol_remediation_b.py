import unittest
from fastapi.testclient import TestClient
from staffdeck_sop_core import SopDefinition
from staffdeck_sop_runtime.api import create_app
import test_execution_v4 as fixtures
from test_execution_v4 import definition


class V3ReplayTests(unittest.TestCase):
    def test_new_request_id_replays_original_payload_without_transition(self):
        app = create_app()
        app.state.sop_store.put(SopDefinition.from_value(definition("leaf")))
        body = {"protocolVersion": "3.0", "sessionId": "session", "sopId": "leaf", "version": "1",
                "requestId": "first", "operationId": "prepare", "turnId": "turn", "idempotencyKey": "logical"}
        with TestClient(app) as client:
            first = client.post("/v1/sessions/session/prepare", json=body)
            self.assertEqual(first.status_code, 200, first.text)
            replay = client.post("/v1/sessions/session/prepare", json={**body, "requestId": "second"})
            self.assertEqual(replay.status_code, 200, replay.text)
            self.assertEqual(replay.json(), {**first.json(), "requestId": "second"})
            original = client.post("/v1/sessions/session/prepare", json=body)
            self.assertEqual(original.json(), first.json())
            conflict = client.post("/v1/sessions/session/prepare", json={**body, "requestId": "third", "sopId": "other"})
            self.assertEqual(conflict.status_code, 409)
            self.assertEqual(conflict.json()["error"]["code"], "SOP_REQUEST_CONFLICT")
            self.assertEqual(client.get("/v1/sessions/session").json()["state"]["revision"], 0)


class CancelAdvanceTests(unittest.TestCase):
    setUp = fixtures.ExecutionTests.setUp
    tearDown = fixtures.ExecutionTests.tearDown
    publish = fixtures.ExecutionTests.publish
    start = fixtures.ExecutionTests.start
    finish = fixtures.ExecutionTests.finish

    def test_cancelled_foreach_planner_preserves_receipt_without_spawning_children(self):
        self.publish(definition("parent", [{"node_id": "each", "type": "foreach",
                                           "subSop": {"sopId": "leaf", "version": "1"}}]))
        run = self.start(sopId="parent")
        call = self.service.claim("host")[0]
        self.service.cancel("project", run, {"requestId": "cancel"})
        self.finish(call, foreach={"items": [{"itemKey": "late", "input": {}}], "concurrency": 1})
        self.assertEqual(len(self.service.rows("executions", run)), 1)
        self.assertEqual(len(self.service.rows("calls", run)), 1)
        self.assertEqual(self.service.get("calls", call["id"])["status"], "completed")
        self.assertEqual(self.service.status("project", run)["status"], "cancelled")
        self.assertEqual(self.service.claim("host"), [])


if __name__ == "__main__":
    unittest.main()
