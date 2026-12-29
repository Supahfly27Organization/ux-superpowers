import type { CSSProperties } from 'react';
import type { Room } from '../api/server.ts';
import { texts } from './texts.ts';
import './BookButton.css';

interface Props {
  room: Room;
  state: 'ready' | 'busy' | 'off';
  /** How long the room is free, from 0 to 1. Beside other rooms, the green is as long as that. */
  share: number;
  onBook: (room: Room) => void;
}

/** The slide of a door sign: a press pushes the plate aside and uncovers the green. */
export function BookButton({ room, state, share, onBook }: Props) {
  return (
    <button
      type="button"
      className={`book-button book-button-${state}`}
      aria-disabled={state === 'ready' ? undefined : true}
      style={{ '--share': share.toFixed(3) } as CSSProperties}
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
