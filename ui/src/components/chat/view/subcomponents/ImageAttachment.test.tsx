// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTestI18n } from '../../../../i18n/testInstance';
import { rasterizeAttachmentImage } from '../../utils/rasterizeAttachmentImage';
import ComposerAttachments from './ComposerAttachments';
import ImageAttachment from './ImageAttachment';

vi.unmock('react-i18next');
vi.mock('../../utils/rasterizeAttachmentImage', () => ({ rasterizeAttachmentImage: vi.fn() }));
beforeEach(() => { vi.mocked(rasterizeAttachmentImage).mockResolvedValue(new Blob(['pixels'], { type: 'image/png' })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('keeps cancel, retry and remove distinct as the file upload changes state', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const i18n = await createTestI18n('en');
  const file = new File(['text'], 'draft.txt', { type: 'text/plain' });
  const files = [new File(['first'], 'draft.txt'), file];
  const onRemove = vi.fn();
  const onRetry = vi.fn();
  const tile = (progress: number, error?: string) => (
    <I18nextProvider i18n={i18n}>
      <ComposerAttachments files={files} onRemove={onRemove} onRetry={onRetry}
        uploading={new Map([[file, progress]])} errors={error ? new Map([[file, error]]) : new Map()} />
    </I18nextProvider>
  );
  const view = render(tile(35));
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('35');
  expect(screen.getByRole('button', { name: 'Cancel upload draft.txt' })).toBeTruthy();

  view.rerender(tile(35, 'Upload failed'));
  expect(screen.queryByRole('progressbar')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(onRetry.mock.calls[0][0]).toBe(file);
  expect(onRemove).not.toHaveBeenCalled();

  view.rerender(tile(100));
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('Upload complete');
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove attachment draft.txt' })[1]);
  expect(onRemove).toHaveBeenCalledWith(1);
});

it.each(['en', 'zh-CN'])('keeps HTML-like filenames inert and readable in %s preview labels', async (locale) => {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:local-image'; }
    static revokeObjectURL() {}
  });
  const i18n = await createTestI18n(locale);
  const name = '<img data-injected="true" onerror="alert(1)"> & {{name}} 中文.png';
  const file = new File(['image'], name, { type: 'image/png' });
  const onPreview = vi.fn();
  const view = render(<I18nextProvider i18n={i18n}>
    <ImageAttachment file={file} onRemove={vi.fn()} onPreview={onPreview} />
  </I18nextProvider>);
  const button = screen.getByRole('button', { name: `${locale === 'en' ? 'Preview' : '预览'} ${name}` });
  expect(screen.getByRole('img').getAttribute('alt')).toBe(name);
  await waitFor(() => expect(screen.getByRole('img').getAttribute('src')).toBe('blob:local-image'));
  expect(button.querySelectorAll('img')).toHaveLength(1);
  expect(view.container.querySelector('[data-injected], [onerror], script')).toBeNull();
  fireEvent.click(button);
  expect(onPreview).toHaveBeenCalledTimes(1);
});

it('does not expose original file bytes when decoding fails', async () => {
    vi.mocked(rasterizeAttachmentImage).mockRejectedValue(new Error('Invalid image'));
    const createObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL() {}
    });
    const i18n = await createTestI18n();
    render(<I18nextProvider i18n={i18n}>
      <ImageAttachment file={new File(['image'], 'image.png', { type: 'image/png' })} onRemove={vi.fn()} />
    </I18nextProvider>);
    await waitFor(() => expect(rasterizeAttachmentImage).toHaveBeenCalled());
    expect(screen.getByRole('img').getAttribute('src')).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
});
