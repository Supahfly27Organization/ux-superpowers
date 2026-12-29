import { Fragment } from 'react';
import type { Minutes, Room } from '../api/server.ts';
import { BookButton } from './BookButton.tsx';
import { texts, time } from './texts.ts';
import './Board.css';

interface Props {
  rooms: Room[];
  minutes: Minutes;
  /** The ID of the room that is being booked. */
  busy?: string;
  isOff: boolean;
  onBook: (room: Room) => void;
}

/** The free rooms by floor, like the board beside the lift. */
export function Board({ rooms, minutes, busy, isOff, onBook }: Props) {
  const state = (room: Room) => (room.id === busy ? 'busy' : isOff || busy !== undefined ? 'off' : 'ready');
  return (
    <div className="board">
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
                  <BookButton room={room} state={state(room)} onBook={onBook} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Facts({ room, minutes }: { room: Room; minutes: Minutes }) {
  const more = [
    ...(room.seats === undefined ? [] : [texts.seats(room.seats)]),
    ...(room.floor === undefined ? [texts.floorUnknown] : []),
  ];
  return (
    <p className="board-facts">
      {room.freeUntil === undefined ? texts.freeFor(minutes) : <>{texts.freeUntil} <b>{time(room.freeUntil)}</b></>}
      {more.map((fact) => (
        <Fragment key={fact}>
          <span className="board-comma">, </span>
          <span className="board-fact">{fact}</span>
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
