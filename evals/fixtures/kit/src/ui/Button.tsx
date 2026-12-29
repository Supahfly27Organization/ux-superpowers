import type { ButtonHTMLAttributes } from 'react';
import './Button.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** One main action for each screen. "danger" is for what cannot be undone. */
  look?: 'main' | 'plain' | 'danger';
  /** While it works, the button keeps the focus and cannot be pressed again. */
  isBusy?: boolean;
};

export function Button({ look = 'plain', isBusy = false, type = 'button', onClick, children, ...rest }: Props) {
  return (
    <button {...rest} type={type} className={`button button-${look}`} aria-disabled={isBusy || undefined}
      onClick={(event) => { if (isBusy) event.preventDefault(); else onClick?.(event); }}>
      {children}
    </button>
  );
}
