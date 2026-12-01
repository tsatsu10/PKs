import './Avatar.css';

export interface AvatarProps {
  name?: string;
  email?: string;
  size?: 24 | 32 | 40 | 64;
  /** Accessible name. Without it the avatar is decorative. */
  label?: string;
}

function initialsOf(source: string): string {
  const words = source.split(/[\s@._-]+/).filter(Boolean);
  if (words.length === 0) return '?';
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (words[0][0] + last).toUpperCase();
}

const HUES = ['indigo-500', 'pink-500', 'green-500', 'amber-400', 'red-400', 'slate-400'];

function hueOf(source: string): number {
  let h = 0;
  for (let i = 0; i < source.length; i += 1) h = (h * 31 + source.charCodeAt(i)) >>> 0;
  return h % 6;
}

/** Initials in a circle. The colour is stable per person. */
export default function Avatar({ name, email, size = 32, label }: AvatarProps) {
  const source = name?.trim() || email?.split('@')[0].trim() || '';
  return (
    <span
      className="ui-avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), background: `color-mix(in srgb, var(--pks-color-${HUES[hueOf(source)]}) 35%, var(--pks-surface-card))` }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {initialsOf(source)}
    </span>
  );
}
