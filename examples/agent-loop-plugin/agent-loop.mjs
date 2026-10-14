/** @type {import('pilotdeck/agent-loop').LoopPlugin} */
export default {
  id: "example-loop-context",
  apiVersion: 2,
  create({ options, state }) {
    const text = options && typeof options === "object" && !Array.isArray(options) && typeof options.text === "string"
      ? options.text : "Explain the checks you actually ran.";
    let requests = state?.version === 1 && typeof state.value === "number" ? state.value : 0;
    return {
      hooks: {
        beforeRequest() {
          requests++;
          return {
            effects: [{ type: "appendContext", messages: [{ role: "user", content: [{ type: "text", text }] }] }],
          };
        },
      },
      snapshot: () => ({ version: 1, value: requests }),
    };
  },
};
