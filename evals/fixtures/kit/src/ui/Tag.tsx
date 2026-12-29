import './Tag.css';

/** A short state in words. The color only repeats what the word says. */
export function Tag({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warning' | 'danger'; children: string }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}
