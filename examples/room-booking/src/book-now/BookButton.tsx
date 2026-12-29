import type { Room } from '../api/server.ts';
import { texts } from './texts.ts';
import './BookButton.css';

interface Props {
  room: Room;
  state: 'ready' | 'busy' | 'off';
  onBook: (room: Room) => void;
}

/** The slide of a door sign: a press pushes the plate aside and uncovers the green. */
export function BookButton({ room, state, onBook }: Props) {
  return (
    <button
      type="button"
      className={`book-button book-button-${state}`}
      aria-disabled={state === 'ready' ? undefined : true}
      data-focus={`room-${room.id}`}
      onClick={state === 'ready' ? () => onBook(room) : undefined}
    >
      <span className="book-button-plate">
        {state === 'busy' ? texts.booking : texts.book}
        <span className="visually-hidden"> {room.name}</span>
      </span>
    </button>
  );
}
