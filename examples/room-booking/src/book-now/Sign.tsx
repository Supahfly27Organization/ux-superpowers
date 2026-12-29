import type { CSSProperties } from 'react';
import { Button } from './Button.tsx';
import type { Attempt, Booking } from './state.ts';
import { texts, time } from './texts.ts';
import './Sign.css';

interface Props {
  booking: Booking;
  /** A booking of another room whose result is not clear. The way back leads there. */
  question?: Attempt;
  onBack: () => void;
}

/** The open sign: the room that is yours, and until when. Large enough to hold up at the door. */
export function Sign({ booking, question, onBack }: Props) {
  const { room, minutes, start, end } = booking;
  return (
    <>
      <section className="sign" tabIndex={-1} data-focus="result" aria-labelledby="sign-title" aria-describedby="sign-until">
        <div className="sign-inside">
          <h1 id="sign-title" className="sign-line">
            {texts.booked} <Big>{room.name}</Big>
            {room.floor !== undefined && <span className="sign-where"> {texts.floor} {room.floor}</span>}
          </h1>
          <p id="sign-until" className="sign-line">
            {end === undefined
              ? <>{texts.yoursFor} <Big>{texts.shortMinutes(minutes)}</Big> <span className="sign-where">{texts.from(start)}</span></>
              : <>{texts.yoursUntil} <Big>{time(end)}</Big></>}
          </p>
        </div>
      </section>
      <div className="wrap sign-after">
        <p>{texts.wrongRoom}</p>
        <Button onPress={onBack}>{question ? texts.backTo(question.room.name) : texts.back}</Button>
      </div>
    </>
  );
}

/** As large as the longest word allows. */
function Big({ children }: { children: string }) {
  const letters = Math.max(5, ...children.split(/\s+/).map((word) => word.length));
  return <span className="sign-big" style={{ '--letters': letters } as CSSProperties}>{children}</span>;
}
