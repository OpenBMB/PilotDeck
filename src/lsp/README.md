# Language servers

Session-owned stdio language servers provide precise read-only source queries.
The OpenShell Gateway composition consumes plugin `lspServers` declarations.

Entry points:

- [Service contract and exports](index.ts).
- [Provider selection and ownership](runtime/LspService.ts).
- [Stdio protocol and process lifecycle](provider/NodeStdioLspProvider.ts).
- [Model-facing query tool](../tool/builtin/lsp.ts).

Supported operations are definition, references, implementation and hover.
Tool positions are one-based UTF-16 coordinates; protocol positions are zero-based.
The provider bounds document size and request/shutdown time.
Session bindings supply remote reads and process preparation. Guest file URIs
are mapped to logical workspace paths, and outside-workspace locations fail.
Disposal prevents new queries and closes pending processes.

See [session execution](../../docs/architecture/session-openshell.md) for composition,
configuration and opt-in OpenShell validation.
