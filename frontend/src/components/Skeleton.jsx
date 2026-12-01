/**
 * Skeleton placeholder for loading states. Use className for size (e.g. skeleton-line, skeleton-card),
 * or `kind` for the library's shapes, which match the real layout:
 * - row: 40 px square + two bars (object rows)
 * - card: 80 px cover + two bars
 * - text: three 14 px bars
 */
export default function Skeleton({ kind, className = '', style = {} }) {
  if (kind) {
    const shape = KINDS[kind];
    return (
      <div className={className || undefined} style={{ display: 'flex', gap: 12, ...shape.box, ...style }} aria-hidden="true">
        {shape.lead && <div className="skeleton" style={shape.lead} />}
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 8, minWidth: 0 }}>
          {shape.bars.map((b, i) => <div key={i} className="skeleton" style={b} />)}
        </div>
      </div>
    );
  }
  return (
    <div
      className={`skeleton ${className}`.trim()}
      style={style}
      aria-hidden="true"
    />
  );
}

const bar = (width, height) => ({ width, maxWidth: '100%', height, borderRadius: height / 2 });

const KINDS = {
  row: { lead: { width: 40, height: 40, borderRadius: 10, flexShrink: 0 }, bars: [bar(220, 12), bar(130, 10)] },
  card: {
    box: { flexDirection: 'column', width: 240, maxWidth: '100%', borderRadius: 16 },
    lead: { height: 80, borderRadius: 16 },
    bars: [bar(180, 12), bar(120, 10)],
  },
  text: { bars: [bar(300, 14), bar(280, 14), bar(190, 14)] },
};

export function SkeletonList({ lines = 5 }) {
  return (
    <ul className="skeleton-list" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <li key={i} className="skeleton-list-item">
          <Skeleton className="skeleton-line" style={{ width: '20%', height: 12 }} />
          <Skeleton className="skeleton-line" style={{ width: '70%', height: 16 }} />
          <Skeleton className="skeleton-line" style={{ width: '50%', height: 12 }} />
        </li>
      ))}
    </ul>
  );
}

export function SkeletonDetail() {
  return (
    <div className="skeleton-detail" aria-hidden="true">
      <Skeleton className="skeleton-line" style={{ width: '40%', height: 28, marginBottom: 8 }} />
      <Skeleton className="skeleton-line" style={{ width: '60%', height: 14, marginBottom: 16 }} />
      <Skeleton className="skeleton-line" style={{ width: '100%', height: 14 }} />
      <Skeleton className="skeleton-line" style={{ width: '100%', height: 14 }} />
      <Skeleton className="skeleton-line" style={{ width: '80%', height: 14, marginBottom: 24 }} />
      <Skeleton className="skeleton-line" style={{ width: '100%', height: 80 }} />
    </div>
  );
}
