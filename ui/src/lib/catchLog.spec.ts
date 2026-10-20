import { describe, expect, it, vi } from "vitest";
import { logUiCatch } from "./catchLog";

describe("logUiCatch", () => {
  it("does not replace the original fallback when error/context getters throw", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = Object.create(new Error("original")) as Error;
    Object.defineProperty(error, "name", { get() { throw new Error("hostile name getter"); } });
    Object.defineProperty(error, "message", { get() { throw new Error("hostile getter"); } });
    const context = {} as { operationId: string };
    Object.defineProperty(context, "operationId", { enumerable: true, get() { throw new Error("hostile context"); } });
    try {
      logUiCatch("ui.test", error, context);
      expect(sessionStorage.getItem('pilotdeck:ui-diagnostics')).toContain('ui.test');
    } finally {
      warn.mockRestore();
    }
  });

  it("preserves caller throw and fallback with broken console and storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => { throw new Error("console failure"); });
    const storage = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("storage failure"); });
    const original = new Error("caller failure");
    const run = (rethrow: boolean) => {
      try { throw original; }
      catch (error) {
        logUiCatch("ui.caller", error);
        if (rethrow) throw error;
        return "fallback";
      }
    };
    try {
      expect(run(false)).toBe("fallback");
      let thrown: unknown;
      try { run(true); } catch (error) { thrown = error; }
      expect(thrown).toBe(original);
      expect(warn).toHaveBeenCalledTimes(2);
    } finally { warn.mockRestore(); storage.mockRestore(); }
  });

  it("logs failures and expected cancellation without error messages", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const debug = vi.spyOn(console, "debug").mockImplementation(() => undefined);
    sessionStorage.clear();
    try {
      logUiCatch("ui.failure", new Error("sensitive business input"));
      logUiCatch("ui.cancel", new DOMException("sensitive cancellation", "AbortError"));
      expect(warn).toHaveBeenCalledWith("[PilotDeck UI] catch", { operation: "ui.failure", errorName: "Error" });
      expect(debug).toHaveBeenCalledWith("[PilotDeck UI] catch", { operation: "ui.cancel", errorName: "AbortError" });
      const saved = sessionStorage.getItem("pilotdeck:ui-diagnostics");
      expect(saved).toContain("ui.failure");
      expect(saved).toContain("ui.cancel");
      expect(saved).not.toContain("sensitive");
    } finally { warn.mockRestore(); debug.mockRestore(); }
  });
});
