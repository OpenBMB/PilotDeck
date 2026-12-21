// Only device-wide UI preferences belong here. Never copy a whole origin's storage.
const flag = (value: string) => value === 'true' || value === 'false';
const between = (min: number, max: number) => (value: string) =>
  Number(value) >= min && Number(value) <= max;
export const layoutFields: Record<string, (value: string) => boolean> = {
  'sidebar-v2-width': between(76, 360),
  'sidebar-v2-projects-conversations-split-v2': value => Number(value) > 0 && Number(value) < 1,
  'pilotdeck:files-panel-layout': value => value === 'vertical' || value === 'horizontal',
  'pilotdeck:files-panel-order': value => value === 'explorer-first' || value === 'assistant-first',
  'pilotdeck:files-assistant-width': between(320, 800),
  'pilotdeck:dashboard-panel-width': between(360, 720),
  codeEditorWordWrap: flag,
  codeEditorShowMinimap: flag,
  codeEditorLineNumbers: flag,
  codeEditorFontSize: value => ['10', '11', '12', '13', '14', '15', '16', '18', '20'].includes(value),
  projectSortOrder: value => value === 'name' || value === 'date',
};

export function normalizeLayout(value: unknown): Record<string, string> {
  const layout: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return layout;
  for (const [key, valid] of Object.entries(layoutFields)) {
    const item = (value as Record<string, unknown>)[key];
    if (typeof item === 'string' && item.length <= 32 && valid(item)) layout[key] = item;
  }
  return layout;
}
