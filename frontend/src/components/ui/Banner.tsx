import type { ReactNode } from 'react';
import { WifiOff, Wifi, RefreshCw, TriangleAlert, Info, X } from 'lucide-react';
import IconButton from './IconButton';
import './Banner.css';

export type BannerTone = 'offline' | 'online' | 'update' | 'warning' | 'info';

export interface BannerProps {
  tone: BannerTone;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const ICONS = { offline: WifiOff, online: Wifi, update: RefreshCw, warning: TriangleAlert, info: Info };

/** A message strip. Announced politely, except warnings, which interrupt. */
export default function Banner({ tone, children, action, onDismiss, className }: BannerProps) {
  const Icon = ICONS[tone];
  return (
    <div
      role={tone === 'warning' ? 'alert' : 'status'}
      className={['ui-banner', `ui-banner--${tone}`, className].filter(Boolean).join(' ')}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{children}</span>
      {action}
      {onDismiss && <IconButton label="Dismiss" icon={X} iconSize={16} onClick={onDismiss} />}
    </div>
  );
}
