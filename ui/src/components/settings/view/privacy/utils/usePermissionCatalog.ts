import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../../../../utils/api';
import { tools } from './constants';

export type PermissionCatalog = {
  tools: string[];
  agents: string[];
  mcp: { name: string; server: string; tool: string }[];
  suggestions: { bash: string[]; terminal: string[]; domains: string[] };
};

const fallback: PermissionCatalog = {
  tools: Object.keys(tools), agents: ['general-purpose', 'explore', 'plan', 'verify'],
  mcp: [], suggestions: { bash: [], terminal: [], domains: [] },
};

function parseCatalog(data: PermissionCatalog): PermissionCatalog {
  const strings = (values: unknown): values is string[] =>
    Array.isArray(values) && values.every(value => typeof value === 'string' && value.length > 0);
  if (!strings(data.tools) || !strings(data.agents) || !Array.isArray(data.mcp)
    || !strings(data.suggestions?.domains) || !strings(data.suggestions?.terminal) || !strings(data.suggestions?.bash)) {
    throw new Error('Invalid permission catalog');
  }
  const registered = new Set(data.tools.filter(name => /^[\w.-]+$/.test(name)));
  const ordered = [...new Set([...Object.keys(tools), ...registered])].filter(name => registered.has(name));
  const mcp = data.mcp.filter(spec => strings([spec.name, spec.server, spec.tool]) && /^mcp__[\w.-]+__[\w.-]+$/.test(spec.name));
  return { ...data, tools: ordered, mcp };
}

// The rules section is keyed by project. Never carry a previous project's
// history into the next one, even if its response arrives out of order.
export function usePermissionCatalog(projectKey: string) {
  const [catalog, setCatalog] = useState(fallback);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const path = '/api/config/permission-catalog' + (projectKey ? '?projectKey=' + encodeURIComponent(projectKey) : '');
    async function fetchCatalog() {
      try {
        const response = await authenticatedFetch(path, { signal: controller.signal });
        if (!response.ok) throw new Error('Catalog unavailable');
        const result = parseCatalog(await response.json());
        if (controller.signal.aborted) return;
        setCatalog(result);
        setFailed(false);
      } catch {
        if (controller.signal.aborted) return;
        setCatalog(fallback);
        setFailed(true);
      }
    }
    void fetchCatalog();
    return () => controller.abort();
  }, [projectKey, version]);
  return { catalog, failed, refresh: () => setVersion(current => current + 1) };
}
