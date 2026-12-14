// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CronSection from './CronSection';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(cleanup);

const scheduler = (checked: boolean) => screen.getByRole('switch', {
  name: 'pilotDeckConfig.panels.cron.enableLabel', checked,
});
const timezone = () => screen.getByRole<HTMLSelectElement>('combobox', {
  name: 'pilotDeckConfig.panels.cron.timezone.label',
});

it.each([undefined, null, {}])('shows runtime defaults and allows disabling scheduling for cron %j', cron => {
  const onChange = vi.fn();
  render(<CronSection config={{ cron }} onChange={onChange} />);
  expect(timezone().value).toBe('UTC');
  expect(screen.getByRole<HTMLInputElement>('spinbutton', {
    name: 'pilotDeckConfig.panels.cron.maxConcurrentRuns.label',
  }).valueAsNumber).toBe(1);
  fireEvent.click(scheduler(true));
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange).toHaveBeenCalledWith({ cron: { enabled: false } });
});

it.each([
  { enabled: false, timezone: 'UTC' },
  { enabled: false, timezone: 'Asia/Tokyo', maxConcurrentRuns: 3 },
])('enables and disables scheduling while preserving $timezone and concurrency', cron => {
  const onChange = vi.fn();
  const view = render(<CronSection config={{ cron }} onChange={onChange} />);
  fireEvent.click(scheduler(false));
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange).toHaveBeenCalledWith({ cron: { ...cron, enabled: true } });
  view.rerender(<CronSection config={onChange.mock.calls[0][0]} onChange={onChange} />);
  fireEvent.click(scheduler(true));
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(onChange).toHaveBeenLastCalledWith({ cron });
});

it('allows switching an implicit UTC scheduler to Shanghai', () => {
  const onChange = vi.fn();
  render(<CronSection config={{ cron: {} }} onChange={onChange} />);
  const row = within(timezone().closest<HTMLElement>('.general-setting-row')!);
  fireEvent.click(row.getByRole('button', { name: 'settingsPage.actions.edit' }));
  fireEvent.change(timezone(), { target: { value: 'Asia/Shanghai' } });
  fireEvent.click(row.getByRole('button', { name: 'settingsPage.actions.save' }));
  expect(onChange).toHaveBeenCalledWith({ cron: { timezone: 'Asia/Shanghai' } });
});
