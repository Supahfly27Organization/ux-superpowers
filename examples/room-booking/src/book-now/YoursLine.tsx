import type { Room } from '../api/server.ts';
import { Button } from './Button.tsx';
import { endedText, type Booking, type Ended } from './state.ts';
import { texts } from './texts.ts';
import './YoursLine.css';

interface Props {
  booking: Booking;
  /** While another booking is on its way, its sign cannot be opened. */
  isOff: boolean;
  onShow: (booking: Booking) => void;
}

/** Stands above the list as long as the booking runs. */
export function YoursLine({ booking, isOff, onShow }: Props) {
  const { room, minutes, start, end } = booking;
  return (
    <section className="yours" aria-label={texts.yourRoom(room.name)}>
      <div className="wrap yours-inside">
        <p className="yours-text">{end === undefined ? texts.youBookedFor(room.name, minutes, start) : texts.youBookedUntil(room.name, end)}</p>
        {/* Only where there is room. Elsewhere it is on the sign. */}
        {room.floor !== undefined && <p className="yours-floor">{texts.floor} {room.floor}</p>}
        <Button look="link" isOff={isOff} focusName={`show-${room.id}`} onPress={() => onShow(booking)}>
          {texts.show}
          <span className="visually-hidden"> {room.name}</span>
        </Button>
      </div>
    </section>
  );
}

/** A booking without a certain answer, after the person has gone on. */
export function MaybeLine({ room }: { room: Room }) {
  return (
    <div className="maybe">
      <p className="wrap maybe-text">{texts.maybeLine(room.name)}</p>
    </div>
  );
}

/** Takes the place of the line, with the same height, until the next press. */
export function EndedLine({ booking }: { booking: Ended }) {
  return (
    <div className="ended">
      <p className="wrap ended-text">{endedText(booking)}</p>
    </div>
  );
}
