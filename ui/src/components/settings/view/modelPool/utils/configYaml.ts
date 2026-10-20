import { logUiCatch } from "../../../../../lib/catchLog";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import type { PilotDeckConfig } from "../types";

export function safeParseYaml(text: string): PilotDeckConfig | null {
  try {
    const value = parseYaml(text);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as PilotDeckConfig;
    }
    return null;
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/components/settings/view/modelPool/utils/configYaml.ts:11", __pilotdeckCaught);
    return null;
  }
}

export function configToYamlString(config: PilotDeckConfig): string {
  return stringifyYaml(config, { indent: 2, lineWidth: 0 });
}
