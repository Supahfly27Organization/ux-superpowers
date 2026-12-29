import { Fragment, type CSSProperties } from 'react';
import type { Minutes, Room } from '../api/server.ts';
import { BookButton } from './BookButton.tsx';
import { texts, time } from './texts.ts';
import './Board.css';

interface Props {
  rooms: Room[];
  /** When this was true. */
  checkedAt: number;
  minutes: Minutes;
  /** The ID of the room that is being booked. */
  busy?: string;
  isOff?: boolean;
  /** Without it the rooms are only named. */
  onBook?: (room: Room) => void;
}

/** The strip of a room that is free for this long fills its column. Longer is not drawn longer. */
const FULL = 4 * 60 * 60_000;

/** The free rooms by floor, like the board beside the lift. */
export function Board({ rooms, checkedAt, minutes, busy, isOff = false, onBook }: Props) {
  const state = (room: Room) => (room.id === busy ? 'busy' : isOff || busy !== undefined ? 'off' : 'ready');
  // Without an end, only the chosen minutes are certain.
  const share = ({ freeUntil = checkedAt + minutes * 60_000 }: Room) => Math.min(1, Math.max(0, (freeUntil - checkedAt) / FULL));
  return (
    <div className="board" style={{ '--rooms': rooms.length } as CSSProperties}>
      <div className="board-floors">
        {byFloor(rooms).map(({ floor, rooms: onFloor }) => (
          <section key={floor ?? 'unknown'} className="board-floor" aria-label={floor === undefined ? texts.floorUnknown : `${texts.floor} ${floor}`}>
            <h2 className="board-number">
              {floor === undefined ? <span className="visually-hidden">{texts.floorUnknown}</span> : <>{texts.floor} <b>{floor}</b></>}
            </h2>
            <ul>
              {onFloor.map((room) => (
                <li key={room.id} className="board-room">
                  <div className="board-text">
                    <h3 className="board-name">{room.name}</h3>
                    <Facts room={room} minutes={minutes} />
                  </div>
                  {onBook && <BookButton room={room} state={state(room)} share={share(room)} onBook={onBook} />}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** The lines of the board without rooms, for a window that has the space. */
export const EmptyBoard = () => <div className="board-empty" aria-hidden="true" />;

function Facts({ room, minutes }: { room: Room; minutes: Minutes }) {
  const more = [
    ...(room.seats === undefined ? [] : [{ is: 'seats', text: texts.seats(room.seats) }]),
    ...(room.floor === undefined ? [{ is: 'no-floor', text: texts.floorUnknown }] : []),
  ];
  return (
    <p className="board-facts">
      <span className="board-until">{room.freeUntil === undefined ? texts.freeFor(minutes) : <>{texts.freeUntil} <b>{time(room.freeUntil)}</b></>}</span>
      {more.map(({ is, text }) => (
        <Fragment key={is}>
          <span className="board-comma">, </span>
          <span className={`board-fact board-${is}`}>{text}</span>
        </Fragment>
      ))}
    </p>
  );
}

/** Floors from low to high, rooms by name. Rooms without a floor come last. */
function byFloor(rooms: Room[]) {
  const floors = [...new Set(rooms.map(({ floor }) => floor))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return floors.map((floor) => ({
    floor,
    rooms: rooms.filter((room) => room.floor === floor).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
  }));
}
