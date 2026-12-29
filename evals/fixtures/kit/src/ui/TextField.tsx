import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';
import './Field.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string;
  /** Stands below the label and stays while the person types. */
  hint?: string;
  error?: string;
};

export function TextField({ label, hint, error, ...rest }: Props) {
  const id = useId();
  const about = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      <input {...rest} id={id} aria-invalid={error ? true : undefined} aria-describedby={about || undefined} />
      {error && <p id={`${id}-error`} className="field-error">{error}</p>}
    </div>
  );
}
