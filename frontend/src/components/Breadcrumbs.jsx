import { Link } from 'react-router-dom';

/**
 * @param {{ items: Array<{ label: string, to?: string }>, separator?: string }} props
 * The top bar uses " / " (the default); the component library shows "›".
 */
export default function Breadcrumbs({ items, separator = '/' }) {
  if (!items?.length) return null;
  const last = items.length - 1;
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol className="breadcrumbs-list">
        {items.map((item, i) => (
          <li key={i} className="breadcrumbs-item">
            {i === last ? (
              item.to ? (
                <Link to={item.to} className="breadcrumbs-current" aria-current="page">{item.label}</Link>
              ) : (
                <span className="breadcrumbs-current" aria-current="page">{item.label}</span>
              )
            ) : item.to ? (
              <Link to={item.to} className="breadcrumbs-link">{item.label}</Link>
            ) : (
              <span>{item.label}</span>
            )}
            {i < last && <span className="breadcrumbs-sep" aria-hidden="true">{separator}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
