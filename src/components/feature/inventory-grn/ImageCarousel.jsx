import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';

/**
 * Full-screen image viewer with previous / next arrows and thumbnails.
 *
 * Props
 *  open        boolean
 *  images      [{ id?, src, alt? }]
 *  startIndex  which image to show first (default 0)
 *  title       heading text, e.g. the item name
 *  onClose     () => void
 *
 * Keyboard: ← / → to move, Esc to close.
 */
export default function ImageCarousel({
  open,
  images = [],
  startIndex = 0,
  title = 'Photos',
  onClose,
}) {
  const [index, setIndex] = useState(startIndex);
  const count = images.length;

  useEffect(() => {
    if (open) setIndex(Math.min(Math.max(startIndex, 0), Math.max(count - 1, 0)));
  }, [open, startIndex, count]);

  const showPrevious = () => setIndex((current) => (current - 1 + count) % count);
  const showNext = () => setIndex((current) => (current + 1) % count);

  useEffect(() => {
    if (!open) return undefined;

    const handleKey = (event) => {
      if (event.key === 'Escape') onClose?.();
      if (count > 1 && event.key === 'ArrowLeft') setIndex((current) => (current - 1 + count) % count);
      if (count > 1 && event.key === 'ArrowRight') setIndex((current) => (current + 1) % count);
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, count, onClose]);

  if (!open) return null;

  const current = images[index];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-800">{title}</h3>
            {count > 0 && (
              <p className="mt-0.5 text-xs text-slate-500">
                {index + 1} / {count}
              </p>
            )}
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Main image */}
        <div className="relative flex min-h-[280px] flex-1 items-center justify-center bg-slate-900">
          {count === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
              <ImageOff size={32} />
              <p className="text-sm">No photos available.</p>
            </div>
          ) : (
            <img
              key={current?.id ?? index}
              src={current?.src}
              alt={current?.alt || `Photo ${index + 1}`}
              className="max-h-[65vh] w-auto max-w-full object-contain"
            />
          )}

          {count > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={showPrevious}
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md transition hover:bg-white"
              >
                <ChevronLeft size={22} />
              </button>

              <button
                type="button"
                aria-label="Next photo"
                onClick={showNext}
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md transition hover:bg-white"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>

        {/* Thumbnails */}
        {count > 1 && (
          <div className="thin-scroll flex shrink-0 gap-2 overflow-x-auto border-t border-slate-200 px-4 py-3">
            {images.map((image, thumbIndex) => (
              <button
                key={image.id ?? thumbIndex}
                type="button"
                aria-label={`Show photo ${thumbIndex + 1}`}
                onClick={() => setIndex(thumbIndex)}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  thumbIndex === index
                    ? 'border-brand-600'
                    : 'border-transparent opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={image.src}
                  alt={image.alt || `Photo ${thumbIndex + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}