// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../utils/api';
import DocumentViewer from './DocumentViewer';

// Captures the options (storage hook, readOnly, callbacks) each viewer was
// mounted with so tests can drive the save flow the way the viewer would.
const viewerMocks = vi.hoisted(() => ({
  mountEditor: vi.fn(() => ({ destroy: vi.fn() })),
  createPptxViewer: vi.fn(() => ({ destroy: vi.fn() })),
}));

vi.mock('../../utils/api', () => ({
  api: {
    readFileBlob: vi.fn(),
    writeDocument: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options?.fileName ? `${key}:${String(options.fileName)}` : key,
  }),
}));

vi.mock('ooxml-core/docx', () => ({
  loadDocx: vi.fn(async () => ({
    model: { blocks: [] },
    save: vi.fn(async () => new Uint8Array()),
  })),
}));

vi.mock('docx-vanilla-viewer', () => ({
  mountEditor: viewerMocks.mountEditor,
}));

const DOCX_FILE = { name: 'sample.docx', path: 'sample.docx', projectName: 'proj' };

const okBlobResponse = (bytes: number[] = [1, 2, 3]) =>
  ({
    ok: true,
    status: 200,
    statusText: 'OK',
    blob: async () => new Blob([new Uint8Array(bytes)]),
  }) as unknown as Response;

const okWriteResponse = (sha256 = 'new-sha') =>
  ({
    ok: true,
    status: 200,
    json: async () => ({ size: 3, sha256 }),
  }) as unknown as Response;

const conflictResponse = () =>
  ({
    ok: false,
    status: 412,
    json: async () => ({ error: 'Document changed on disk since it was loaded.' }),
  }) as unknown as Response;

// The hook hashes the loaded bytes with Web Crypto; jsdom lacks subtle.
const stubSha256 = (digestHex: string) => {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      subtle: {
        digest: vi.fn(async () => {
          const out = new Uint8Array(32);
          for (let i = 0; i < digestHex.length / 2; i += 1) {
            out[i] = parseInt(digestHex.slice(i * 2, i * 2 + 2), 16);
          }
          return out.buffer;
        }),
      },
    },
  });
};

const renderViewer = () =>
  render(
    <DocumentViewer
      file={DOCX_FILE}
      projectName="proj"
      isSidebar
      isFullscreen={false}
      onClose={vi.fn()}
      onToggleFullscreen={vi.fn()}
    />,
  );

/** Pull the storage hook the docx viewer was mounted with. */
const mountedDocxOptions = () =>
  (viewerMocks.mountEditor.mock.calls.at(-1) as unknown as [HTMLElement, Record<string, any>])[1];

describe('DocumentViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubSha256('a'.repeat(64));
    vi.mocked(api.readFileBlob).mockResolvedValue(okBlobResponse());
    vi.mocked(api.writeDocument).mockResolvedValue(okWriteResponse());
  });

  afterEach(() => {
    cleanup();
  });

  it('mounts the editable docx viewer host for .docx files', async () => {
    renderViewer();
    await waitFor(() => expect(viewerMocks.mountEditor).toHaveBeenCalled());
    expect(screen.getByTestId('docx-viewer-host')).toBeTruthy();
    expect(screen.getByText('sample.docx')).toBeTruthy();
    // Editing is on and a host storage hook is wired for the save lane.
    const options = mountedDocxOptions();
    expect(options.readOnly).toBe(false);
    expect(typeof options.storage?.save).toBe('function');
  });

  it('shows a retryable error state when the document cannot load', async () => {
    vi.mocked(api.readFileBlob).mockRejectedValue(new Error('boom'));
    renderViewer();
    await waitFor(() => expect(screen.getByText('loadError.title')).toBeTruthy());
    expect(screen.getByText('loadError.retry')).toBeTruthy();
    expect(screen.queryByTestId('docx-viewer-host')).toBeNull();
  });

  it('persists viewer-serialized bytes through the write lane on save', async () => {
    renderViewer();
    await waitFor(() => expect(viewerMocks.mountEditor).toHaveBeenCalled());

    const { storage } = mountedDocxOptions();
    await storage.save(new Uint8Array([9, 9, 9]));

    await waitFor(() => expect(api.writeDocument).toHaveBeenCalledTimes(1));
    const [projectName, filePath, bytes, baseSha256] = vi.mocked(api.writeDocument).mock.calls[0];
    expect(projectName).toBe('proj');
    expect(filePath).toBe('sample.docx');
    expect(Array.from(bytes as Uint8Array)).toEqual([9, 9, 9]);
    // baseSha256 is the hash of the bytes we loaded (stubbed above).
    expect(baseSha256).toBe('a'.repeat(64));
  });

  it('surfaces the conflict dialog when the server reports a 412', async () => {
    vi.mocked(api.writeDocument).mockResolvedValue(conflictResponse());
    renderViewer();
    await waitFor(() => expect(viewerMocks.mountEditor).toHaveBeenCalled());

    const { storage } = mountedDocxOptions();
    // The storage hook rejects on conflict so the viewer reports save failure.
    await expect(storage.save(new Uint8Array([9, 9, 9]))).rejects.toThrow();

    await waitFor(() => expect(screen.getByText('conflict.title')).toBeTruthy());
    expect(screen.getByText('conflict.reload')).toBeTruthy();
    expect(screen.getByText('conflict.overwrite')).toBeTruthy();
  });

  it('re-reads the current sha and retries when the user chooses overwrite', async () => {
    vi.mocked(api.writeDocument)
      .mockResolvedValueOnce(conflictResponse())
      .mockResolvedValueOnce(okWriteResponse());
    renderViewer();
    await waitFor(() => expect(viewerMocks.mountEditor).toHaveBeenCalled());

    const { storage } = mountedDocxOptions();
    await expect(storage.save(new Uint8Array([9, 9, 9]))).rejects.toThrow();
    await waitFor(() => expect(screen.getByText('conflict.title')).toBeTruthy());

    // Overwrite: re-reads the file (2nd readFileBlob call) then writes again.
    screen.getByText('conflict.overwrite').click();
    await waitFor(() => expect(api.writeDocument).toHaveBeenCalledTimes(2));
    expect(api.readFileBlob).toHaveBeenCalledTimes(2);
  });
});