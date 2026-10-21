import assert from "node:assert/strict";
import test from "node:test";
import { createDesktopM1Source, type ServicePriceEvidence } from "./C-M1-desktop-source.js";

const fixture: ServicePriceEvidence = { source: "test-only synthetic tariff, never pass to live",
  observedAt: "2026-10-21T00:00:00Z", currency: "CNY", inputPerMillionUpper: 1,
  outputPerMillionUpper: 1, fixedPerRequestUpper: 0, totalInputUpper: 1000, encodedInputUpper: async () => 1 };

test("missing price, currency and over-budget evidence reject before desktop credentials are read", () => {
  for (const change of [{ source: "" }, { observedAt: "unknown" }, { currency: "USD" },
    { inputPerMillionUpper: NaN }, { totalInputUpper: 0 }, { inputPerMillionUpper: 100001 },
    { fixedPerRequestUpper: 26 }, { encodedInputUpper: undefined }]) {
    assert.throws(() => createDesktopM1Source({ ...fixture, ...change } as ServicePriceEvidence));
  }
});
