import { useEffect, useRef, useState } from 'react';
import type { SaveFields } from './save/saveQueue';
import type { ObjectRow } from './types';

type Props = {
  object: ObjectRow;
  /** What the fields start from: the server row with any unsent edits on top. */
  initial: Pick<ObjectRow, 'title' | 'summary' | 'key_points'>;
  editable: boolean;
  onChange: (fields: SaveFields) => void;
  /** Focus the title on mount. */
  autoFocusTitle: boolean;
};

const keyPointsText = (points: unknown) =>
  (Array.isArray(points) ? points : []).map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join('\n');

const keyPointsList = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

/**
 * Title (the page's h1), summary and key points, edited in place. Uncontrolled (defaultValue), so
 * typing never re-renders the page (only the title's tooltip here); the parent remounts them (via
 * key) when the object reloads.
 */
export default function InPlaceFields({ object, initial, editable, onChange, autoFocusTitle }: Props) {
  const titleRef = useRef<HTMLInputElement>(null);
  // A long title ellipsizes: its full text goes in `title`, kept up to date as it is typed.
  const [titleText, setTitleText] = useState(initial.title ?? '');
  // Only a brand-new, empty object takes focus (phones must not pop the keyboard on open).
  const focusOnMount = useRef(autoFocusTitle);
  useEffect(() => {
    if (focusOnMount.current) titleRef.current?.focus();
  }, []);

  return (
    <div className="object-fields">
      {/* Empty, the input gives the heading no text: name it as its placeholder does. */}
      <h1 className="object-title" aria-label={titleText.trim() ? undefined : 'Untitled'}>
        <input
          ref={titleRef}
          type="text"
          className="object-title-input"
          aria-label="Title"
          placeholder="Untitled"
          defaultValue={initial.title ?? ''}
          title={titleText || undefined}
          readOnly={!editable}
          onChange={(e) => { setTitleText(e.target.value); onChange({ title: e.target.value.trim() }); }}
          maxLength={500}
        />
      </h1>
      <textarea
        className="object-summary-input"
        aria-label="Summary"
        placeholder="Add a summary"
        rows={1}
        defaultValue={initial.summary ?? ''}
        readOnly={!editable}
        onChange={(e) => onChange({ summary: e.target.value.trim() === '' ? null : e.target.value })}
      />
      <textarea
        className="object-keypoints-input"
        aria-label="Key points"
        placeholder={object.type === 'bookmark' ? 'Why this link matters, one per line' : 'Key points, one per line'}
        rows={2}
        defaultValue={keyPointsText(initial.key_points)}
        readOnly={!editable}
        onChange={(e) => onChange({ key_points: keyPointsList(e.target.value) })}
      />
    </div>
  );
}
