import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import type { Crumb } from './routeMeta';

export interface MobileHeaderProps {
  /** The parent page, shown as "‹ <label>". */
  back?: Required<Crumb>;
  /** A 30/800 h1. Leave it out when the page renders its own h1. */
  title?: string;
  /** Between the back pill and the trailing slot, centred: the object page's save state. */
  centre?: ReactNode;
  /** Right-hand actions, e.g. "Select" or "+ New". */
  trailing?: ReactNode;
}

/** A pushed page's header at ≤ 768 px (mobile-inventory §1.8): back pill, large title, trailing slot. */
export default function MobileHeader({ back, title, centre, trailing }: MobileHeaderProps) {
  return (
    <div className="mobile-header">
      <div className="mobile-header-row">
        {back && (
          <Link to={back.to} className="mobile-back">
            <ChevronLeft size={20} aria-hidden="true" />
            <span className="ui-visually-hidden">Back to</span> {back.label}
          </Link>
        )}
        {centre && <div className="mobile-header-centre">{centre}</div>}
        {trailing && <div className="mobile-header-trailing">{trailing}</div>}
      </div>
      {title && <h1 className="mobile-header-title">{title}</h1>}
    </div>
  );
}
