import type { ReactNode } from 'react';
import './Button.css';

interface Props {
  look?: 'quiet' | 'main' | 'on-plate' | 'link';
  /** Off, but still reachable: the focus must not get lost while a request is on its way. */
  isOff?: boolean;
  focusName?: string;
  onPress: () => void;
  children: ReactNode;
}

/** For everything but booking a room. */
export function Button({ look = 'quiet', isOff = false, focusName, onPress, children }: Props) {
  return (
    <button type="button" className={`button button-${look}`} aria-disabled={isOff || undefined} data-focus={focusName} onClick={isOff ? undefined : onPress}>
      {children}
    </button>
  );
}
