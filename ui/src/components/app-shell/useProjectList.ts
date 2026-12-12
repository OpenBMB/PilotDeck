import { useMemo } from 'react';
import { useProjectSortOrder } from '../../hooks/useProjectSortOrder';
import { useProjectDisplayName } from '../../lib/customNames';
import type { Project } from '../../types/app';
import { compareProjectsBySidebarOrder, isGeneralProject } from './appShellSelection';

export function useProjectList(projects: readonly Project[], selected?: Project | null) {
  const order = useProjectSortOrder();
  const label = useProjectDisplayName();
  const items = useMemo(() => {
    const regular = projects.filter(project => !isGeneralProject(project));
    if (selected && !isGeneralProject(selected) && !regular.some(project => project.name === selected.name)) {
      regular.unshift(selected);
    }
    return regular.sort((a, b) => order === 'name'
      ? label(a).localeCompare(label(b))
      : compareProjectsBySidebarOrder(a, b, label));
  }, [projects, selected, order, label]);
  return { items, label };
}
