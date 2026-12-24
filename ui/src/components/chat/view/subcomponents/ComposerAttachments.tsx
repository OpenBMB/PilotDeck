import { useCallback, useEffect, useRef, useState } from 'react';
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
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    if (files.length > previousCount.current) rail.scrollLeft = rail.scrollWidth;
    previousCount.current = files.length;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [files, updateEdges]);
  const scroll = (direction: number) => railRef.current?.scrollBy({ left: direction * railRef.current.clientWidth * 0.8, behavior: 'smooth' });
  const scrollButton = 'absolute top-1/2 z-10 -translate-y-1/2 rounded-full border border-border bg-popover p-1 text-popover-foreground shadow-sm hover:bg-secondary';
  return (
    <div role="group" aria-label={t('attachmentPreview.count', { count: files.length })} className="relative min-w-0">
      {edges.left && (
        <button type="button" onClick={() => scroll(-1)} aria-label={t('attachmentPreview.scrollPrevious')} className={`${scrollButton} left-0`}>
          <ChevronLeft size={16} />
        </button>
      )}
      <div ref={railRef} onScroll={updateEdges} className="flex gap-3.5 overflow-x-auto overscroll-x-contain p-2 [scrollbar-width:none]">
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
