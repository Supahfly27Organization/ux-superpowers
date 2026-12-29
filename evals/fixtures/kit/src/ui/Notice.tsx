import type { ReactNode } from 'react';
import './Notice.css';

/** A message in the page. A problem is read out at once, everything else when the person pauses. */
export function Notice({ tone = 'neutral', title, children }: { tone?: 'neutral' | 'good' | 'danger'; title: string; children?: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <strong>{title}</strong>
      {children}
    </div>
  );
}
