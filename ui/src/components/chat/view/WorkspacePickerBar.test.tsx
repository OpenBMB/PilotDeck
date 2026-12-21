// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderView, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestI18n } from '../../../i18n/testInstance';
import type { Project } from '../../../types/app';
import WorkspacePickerBar from './WorkspacePickerBar';

const i18n = await createTestI18n();
const render = (picker: React.ReactElement) => renderView(<I18nextProvider i18n={i18n}>{picker}</I18nextProvider>);

const general: Project = {
  name: 'general',
  displayName: 'general',
  fullPath: '/workspace/general',
  sessions: [],
};

const office: Project = {
  name: 'office',
  displayName: 'office',
  fullPath: '/workspace/office',
  sessions: [],
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('WorkspacePickerBar', () => {
  it('presents a transient missing selection as General', () => {
    render(
      <WorkspacePickerBar
        projects={[general, office]}
        selectedProject={null}
        onSelectProject={vi.fn()}
        onSelectNone={vi.fn()}
        onCreateProject={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /通用对话|General conversation/ })).toBeTruthy();
  });

  it('lists existing projects, supports search, and exposes create/none actions', () => {
    const onSelectProject = vi.fn();
    const onSelectNone = vi.fn();
    const onCreateProject = vi.fn();

    render(
      <WorkspacePickerBar
        projects={[general, office]}
        selectedProject={null}
        onSelectProject={onSelectProject}
        onSelectNone={onSelectNone}
        onCreateProject={onCreateProject}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /通用对话|General conversation/ }));
    expect(screen.getByPlaceholderText(/搜索项目|Search projects/)).toBeTruthy();
    expect(screen.getByText('office')).toBeTruthy();
    expect(screen.queryByText('general')).toBeNull();

    fireEvent.click(screen.getByText('office'));
    expect(onSelectProject).toHaveBeenCalledWith(office);

    fireEvent.click(screen.getByRole('button', { name: /通用对话|General conversation/ }));
    fireEvent.click(screen.getByText(/新建项目|New project/));
    expect(onCreateProject).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /通用对话|General conversation/ }));
    const generalActions = screen.getAllByText(/通用对话|General conversation/);
    fireEvent.click(generalActions[generalActions.length - 1]);
    expect(onSelectNone).toHaveBeenCalledTimes(1);
  });

  it('shows the selected project name', () => {
    render(
      <WorkspacePickerBar
        projects={[general, office]}
        selectedProject={office}
        onSelectProject={vi.fn()}
        onSelectNone={vi.fn()}
        onCreateProject={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /office/ })).toBeTruthy();
  });

  it('uses the sidebar sort order and searches renamed project labels', () => {
    const older: Project = {
      name: 'Users-wukai-test0806',
      displayName: 'test0806',
      fullPath: '/tmp/test0806',
      lastActivity: 1787215786943,
      sessions: [],
    };
    const newer: Project = {
      name: 'Users-wukai-test0807',
      displayName: 'test0807',
      fullPath: '/tmp/test0807',
      lastActivity: 1787570906592,
      sessions: [],
    };
    const desktop: Project = {
      name: 'Desktop',
      displayName: 'Desktop',
      fullPath: '/tmp/Desktop',
      lastActivity: 1788000000000,
      sessions: [],
    };

    render(
      <WorkspacePickerBar
        projects={[general, older, newer, desktop]}
        selectedProject={null}
        onSelectProject={vi.fn()}
        onSelectNone={vi.fn()}
        onCreateProject={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /通用对话|General conversation/ }));
    const labels = () => screen
      .getAllByRole('option')
      .map((node) => node.textContent?.trim());
    expect(labels()).toEqual(['Desktop', 'test0807', 'test0806']);
    localStorage.setItem('pilotdeck-settings', JSON.stringify({ projectSortOrder: 'name' }));
    act(() => { window.dispatchEvent(new Event('pilotdeck-settings-changed')); });
    expect(labels()).toEqual(['Desktop', 'test0806', 'test0807']);
    localStorage.setItem('pilotdeck:customProjectNames', JSON.stringify({ [newer.name]: 'Archive' }));
    act(() => { window.dispatchEvent(new Event('customnames:changed')); });
    expect(labels()).toEqual(['Archive', 'Desktop', 'test0806']);
    fireEvent.change(screen.getByPlaceholderText(/搜索项目|Search projects/), { target: { value: 'arch' } });
    expect(labels()).toEqual(['Archive']);
  });
});
