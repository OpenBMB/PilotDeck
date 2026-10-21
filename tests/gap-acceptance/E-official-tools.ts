import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function officialModule(name: string): Promise<any> {
  const root = process.env.E_OFFICIAL_TOOLS_ROOT;
  if (!root) throw new Error("E_OFFICIAL_TOOLS_ROOT must identify the isolated frozen SDK installation");
  const require = createRequire(join(root, "package.json"));
  return import(pathToFileURL(require.resolve(name)).href);
}

export const evidenceRoot = () => {
  const root = process.env.E_ACCEPTANCE_EVIDENCE;
  if (!root) throw new Error("E_ACCEPTANCE_EVIDENCE is required");
  return root;
};
