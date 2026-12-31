import { useEffect, useRef } from 'react';
import type { ChapterId } from '../engine/Scene';
import { CHAPTERS } from './chapters';
import { ui, word, type Lang } from './i18n';

interface ChapterNavProps {
  active: ChapterId;
  lang: Lang;
  onSelect: (id: ChapterId) => void;
}

/** Milliseconds the row takes to bring the playing chapter into view. */
const GLIDE = 450;

export function ChapterNav({ active, lang, onSelect }: ChapterNavProps): JSX.Element {
  const activeRef = useRef<HTMLButtonElement>(null);

  // On a phone the list is one scrolling row, so the chapter that is playing can
  // sit off screen — including when the idle timer returns to the prologue on
  // its own. Bringing it back into view is the only way the row stays a
  // statement of where you are rather than a list you have to search.
  //
  // Moved by hand, frame by frame: the browser's own smooth scroll gives up
  // half way when the page is busy, and a change of chapter is when it is busiest.
  useEffect(() => {
    const item = activeRef.current;
    const rail = item?.parentElement;
    if (!item || !rail || rail.scrollWidth <= rail.clientWidth) return undefined;
    const from = rail.scrollLeft;
    const box = item.getBoundingClientRect();
    const frame = rail.getBoundingClientRect();
    const middle = from + box.left - frame.left - (frame.width - box.width) / 2;
    const to = Math.min(Math.max(middle, 0), rail.scrollWidth - rail.clientWidth);
    const start = performance.now();
    let raf = 0;
    const step = (): void => {
      const t = Math.min(1, (performance.now() - start) / GLIDE);
      rail.scrollLeft = from + (to - from) * (1 - (1 - t) ** 3);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    // A finger on the row has the last word.
    const stop = (): void => cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
    rail.addEventListener('pointerdown', stop);
    return () => {
      stop();
      rail.removeEventListener('pointerdown', stop);
    };
  }, [active, lang]);

  return (
    <nav className="chapters" aria-label={ui('chapters', lang)}>
      {CHAPTERS.map(chapter => {
        const isActive = chapter.id === active;
        return (
          <button
            key={chapter.id}
            ref={isActive ? activeRef : undefined}
            type="button"
            className={isActive ? 'chapter chapter--active' : 'chapter'}
            aria-current={isActive ? 'true' : undefined}
            // Fires on press rather than click: on a panel with any input lag,
            // waiting for the full tap makes the interface feel unresponsive.
            onPointerDown={() => onSelect(chapter.id)}
          >
            <span className="chapter__numeral">{chapter.numeral}</span>
            <span className="chapter__name">{word(chapter.name, lang)}</span>
            <span className="chapter__rule" aria-hidden="true" />
          </button>
        );
      })}
    </nav>
  );
}
