import { Fragment } from 'react';
import './Highlight.css';

/**
 * Renders a ts_headline snippet. Only literal `<b>…</b>` pairs become <mark className="ui-highlight">; every other character,
 * including other tags and an unclosed `<b>`, is plain text. Never uses innerHTML.
 */
export default function Highlight({ text }: { text: string }) {
  const parts: { text: string; mark: boolean }[] = [];
  let rest = text;
  while (rest) {
    const open = rest.indexOf('<b>');
    const close = open < 0 ? -1 : rest.indexOf('</b>', open + 3);
    if (open < 0 || close < 0) {
      parts.push({ text: rest, mark: false });
      break;
    }
    if (open > 0) parts.push({ text: rest.slice(0, open), mark: false });
    parts.push({ text: rest.slice(open + 3, close), mark: true });
    rest = rest.slice(close + 4);
  }
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p.mark ? <mark className="ui-highlight">{p.text}</mark> : p.text}</Fragment>
      ))}
    </>
  );
}
