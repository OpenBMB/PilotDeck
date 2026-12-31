import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ImageAttachment from './ImageAttachment';
import AttachmentPreview from './AttachmentPreview';

export default function ComposerAttachments({ files, uploading, errors, onRemove, onRetry }: {
  files: File[]; uploading: Map<File, number>; errors: Map<File | string, string>;
  onRemove: (index: number) => void; onRetry: (file: File) => void;
}) {
  const { t } = useTranslation('chat');
  const [preview, setPreview] = useState<File | null>(null);
  const [overflow, setOverflow] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: false });
  const railRef = useRef<HTMLDivElement>(null);
  const fileKeys = useRef(new WeakMap<File, number>());
  const nextKey = useRef(0);
  for (const file of files) {
    if (!fileKeys.current.has(file)) fileKeys.current.set(file, nextKey.current++);
  }
  const previousCount = useRef(files.length);
  const close = useCallback(() => setPreview(null), []);
  const updateEdges = useCallback(() => {
    const rail = railRef.current;
    if (rail) setEdges({ left: rail.scrollLeft > 1, right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1 });
  }, []);
  useLayoutEffect(() => {
    const rail = railRef.current;
    const container = rail?.parentElement;
    if (!rail || !container) return;
    const measure = () => {
      // Measure against the full row so the arrows never cause their own overflow.
      const needsButtons = rail.scrollWidth > container.clientWidth;
      if (needsButtons !== overflow) {
        setOverflow(needsButtons);
        return;
      }
      if (files.length > previousCount.current) rail.scrollLeft = rail.scrollWidth;
      previousCount.current = files.length;
      updateEdges();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [files, overflow, updateEdges]);
  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const bounds = rail.getBoundingClientRect();
    const tiles = Array.from(rail.children);
    const target = direction > 0
      ? tiles.find(tile => tile.getBoundingClientRect().right > bounds.right + 1)
      : tiles.reverse().find(tile => tile.getBoundingClientRect().left < bounds.left - 1);
    if (target) {
      target.scrollIntoView({ inline: direction > 0 ? 'start' : 'end', block: 'nearest', behavior: 'smooth' });
    } else {
      rail.scrollTo({ left: direction > 0 ? rail.scrollWidth : 0, behavior: 'smooth' });
    }
  };
  const scrollButton = 'absolute top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-border bg-popover text-popover-foreground shadow-sm hover:bg-secondary';
  return (
    <div className="relative min-w-0">
      {edges.left && (
        <button type="button" onClick={() => scroll(-1)} aria-label={t('attachmentPreview.scrollPrevious')} className={`${scrollButton} left-0`}>
          <ChevronLeft size={16} />
        </button>
      )}
      <div
        role="group"
        aria-label={t('attachmentPreview.count', { count: files.length })}
        ref={railRef}
        onScroll={updateEdges}
        className={`flex gap-3.5 overflow-x-auto overscroll-x-contain scroll-px-2 p-2 [scrollbar-width:none] ${overflow ? 'mx-6' : ''}`}
      >
        {files.map((file, index) => (
          <ImageAttachment
            key={fileKeys.current.get(file)}
            file={file}
            onPreview={() => setPreview(file)}
            onRemove={() => onRemove(index)}
            onRetry={() => onRetry(file)}
            uploadProgress={uploading.get(file)}
            error={errors.get(file)}
          />
        ))}
      </div>
      {edges.right && (
        <button type="button" onClick={() => scroll(1)} aria-label={t('attachmentPreview.scrollNext')} className={`${scrollButton} right-0`}>
          <ChevronRight size={16} />
        </button>
      )}
      {preview && files.includes(preview) && <AttachmentPreview files={files} initialFile={preview} onClose={close} />}
    </div>
  );
}
