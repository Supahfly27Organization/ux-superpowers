import type { ReactNode } from 'react';
import './Notice.css';

interface Props {
  title: string;
  text?: string;
  /** Without a list below it, the plate is as large as the sign. */
  isAlone?: boolean;
  /** IDs of texts outside the plate that belong to the message. */
  alsoRead?: string;
  /** Text that the plate has shown until now. It keeps its space, so that nothing below it moves. */
  keepsSpaceOf?: { title: string; text: string };
  children?: ReactNode;
}

/** The closed plate: what happened, and that nothing is yours. */
export function Notice({ title, text, isAlone = false, alsoRead = '', keepsSpaceOf, children }: Props) {
  return (
    <section
      className={`notice ${isAlone ? 'notice-alone' : ''}`}
      tabIndex={-1}
      data-focus="result"
      aria-labelledby="notice-title"
      aria-describedby={text ? `notice-text ${alsoRead}`.trim() : undefined}
    >
      <div className="notice-inside">
        <div>
          <h2 id="notice-title" className="notice-title">{title}</h2>
          {text && <p id="notice-text" className="notice-text">{unbroken(text)}</p>}
          {children && <div className="notice-action">{children}</div>}
        </div>
        {keepsSpaceOf && (
          <div className="notice-space" aria-hidden="true">
            <p className="notice-title">{keepsSpaceOf.title}</p>
            <p className="notice-text">{keepsSpaceOf.text}</p>
          </div>
        )}
      </div>
    </section>
  );
}

/** The name of the network stays on one line. */
const unbroken = (text: string) => text.split(/(Wi-Fi)/).map((part, i) => (part === 'Wi-Fi' ? <span key={i} className="notice-unbroken">{part}</span> : part));
