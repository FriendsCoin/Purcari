import { useEffect, useRef } from 'react';
import type { ChapterId } from '../engine/Scene';
import { CHAPTERS } from './chapters';
import { word, type Lang } from './i18n';

interface ChapterNavProps {
  active: ChapterId;
  lang: Lang;
  onSelect: (id: ChapterId) => void;
}

export function ChapterNav({ active, lang, onSelect }: ChapterNavProps): JSX.Element {
  const activeRef = useRef<HTMLButtonElement>(null);

  // On a phone the list is one scrolling row, so the chapter that is playing can
  // sit off screen — including when the idle timer returns to the prologue on
  // its own. Bringing it back into view is the only way the row stays a
  // statement of where you are rather than a list you have to search.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  return (
    <nav className="chapters" aria-label="Chapitres">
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
