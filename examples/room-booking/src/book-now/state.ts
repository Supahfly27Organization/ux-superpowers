import type { Minutes, Room } from '../api/server.ts';
import { texts } from './texts.ts';

/** The answer of the server about free rooms, and when it was true. */
export interface FreeRooms {
  rooms: Room[];
  /** Only when nothing is free for 60 minutes: the rooms that are free for 30. */
  shorter?: Room[];
  checkedAt: number;
}

export interface Booking {
  room: Room;
  minutes: Minutes;
  start: number;
  /** Missing when the server gave none. */
  end?: number;
  /** The end on the clock of this device. Only when that clock is so wrong that the booking would be over at once. */
  runsUntil?: number;
}

/** A press on Book without a certain answer: the room may be theirs. */
export interface Attempt {
  room: Room;
  minutes: Minutes;
  /** When it was pressed. */
  since: number;
  /** The page was loaded again before the answer, so the server may still be at work. */
  isReloaded?: boolean;
  /** The server has answered: taken. The one who took it may be this person, with an earlier try. */
  isTaken?: boolean;
  /** The person has read that it was not booked. Still, a second try that ends with taken may be this one. */
  isDenied?: boolean;
}

/** What the server has answered, while the connection was gone. It waits until a plate has told it. */
export interface Untold extends Attempt {
  is: 'taken' | 'refused';
}

/** Stands above the list. */
export type ListNotice =
  /** `keepsSpace`: it takes the place of the plate for the connection, and nothing below it moves. */
  | { is: 'taken' | 'not-booked' | 'refused'; room: Room; keepsSpace?: boolean }
  | { is: 'offline' | 'connected' };

/** Stands alone, without a list. */
export type AloneNotice =
  /** `isReloaded`: the page was loaded again before an answer came. */
  | { is: 'checking'; room: Room; isReloaded?: boolean }
  /** `unknown`: the server cannot be reached. `unknown-refused`: it does not know the device. */
  | { is: 'maybe-yours' | 'taken-again' | 'unknown' | 'unknown-refused'; room: Room }
  | { is: 'not-loaded' | 'unknown-device' | 'offline' };

export type Phase =
  | { name: 'loading' }
  | { name: 'list'; list: FreeRooms; notice?: ListNotice }
  | { name: 'booking'; list: FreeRooms; room: Room }
  | { name: 'booked'; booking: Booking }
  | { name: 'alone'; notice: AloneNotice };

/** What gets the focus: the title, the plate or the sign, the chosen minutes, or the button of a room by its ID. */
export type FocusTarget = 'title' | 'result' | 'minutes' | { room: string };

export interface State {
  phase: Phase;
  minutes: Minutes;
  /** The bookings that run. */
  mine: Booking[];
  /** The booking that is on its way, or whose result is not clear. Open until the app knows more or the person leaves the plate. */
  open?: Attempt;
  /** Earlier bookings without an answer. If their room is taken, it may be this person who has it. */
  unanswered: Attempt[];
  untold?: Untold;
  /** Bookings that have ended, until the next press. */
  ended: Booking[];
  /** How often the connection has gone. Each time gets a new plate. */
  outages: number;
  /** What a screen reader says without having the focus there. */
  said: string;
  /** A new object each time the focus has to move. */
  focus?: { on: FocusTarget };
}

export type Action =
  /** `isPress` is false when nobody asked for it, as when a person returns to the app. */
  | { type: 'load'; minutes: Minutes; isPress: boolean; focus?: FocusTarget }
  | { type: 'loaded'; list: FreeRooms; focus?: FocusTarget; isReconnected?: boolean }
  | { type: 'alone'; notice: AloneNotice }
  /** `outcome`: what the server has answered to the open booking. */
  | { type: 'offline'; list?: FreeRooms; outcome?: Untold['is'] }
  | { type: 'reconnected'; list: FreeRooms; focus?: FocusTarget }
  | { type: 'book'; room: Room; now: number }
  /** The booking got no certain answer, and the app looks up what became of it. */
  | { type: 'look-up'; isPress: boolean }
  | { type: 'booked'; booking: Booking }
  | { type: 'not-booked'; is: 'taken' | 'not-booked' | 'refused'; room: Room; list: FreeRooms }
  | { type: 'show'; booking: Booking }
  | { type: 'ended'; bookings: Booking[]; focus?: FocusTarget };

export const endOf = ({ start, end, minutes, runsUntil }: Booking) => runsUntil ?? end ?? start + minutes * 60_000;
/** Whether a booking without an answer, if it worked, still runs. */
export const mayRun = ({ since, minutes }: Attempt, now: number) => since + minutes * 60_000 > now;

export interface Kept {
  bookings: Booking[];
  /** The booking whose sign is open. */
  shown?: Booking;
  open?: Attempt;
  unanswered: Attempt[];
  untold?: Untold;
}

export function startState({ bookings, shown, open: kept, unanswered, untold }: Kept): State {
  const open = kept && { ...kept, isReloaded: true };
  const state: State = {
    phase: { name: 'loading' }, minutes: (open ?? untold)?.minutes ?? 30, mine: bookings, unanswered: open ? withAttempt(unanswered, open) : unanswered, ended: [],
    outages: 0, said: '',
    ...(open && { open }), ...(untold && { untold }),
  };
  if (shown) return { ...state, phase: { name: 'booked', booking: shown } };
  if (open) {
    const notice: AloneNotice = open.isTaken ? { is: 'taken-again', room: open.room } : { is: 'checking', room: open.room, isReloaded: true };
    return { ...state, phase: { name: 'alone', notice }, ...focusOn('result') };
  }
  return { ...state, said: texts.looking };
}

export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'load':
      return {
        ...closed(state), phase: { name: 'loading' }, minutes: action.minutes, ended: action.isPress ? [] : state.ended, said: texts.looking,
        ...focusOn(action.focus),
      };
    case 'loaded': {
      const list = withoutMine(action.list, state.mine);
      if (state.untold) return tell(state, state.untold, list, action.isReconnected);
      const said = [action.isReconnected && texts.connected, ...state.ended.map(endedText), ...amount(list, state.minutes)];
      return { ...state, phase: { name: 'list', list }, said: said.filter(Boolean).join(' '), ...focusOn(action.focus) };
    }
    case 'alone':
      // Nothing was booked, so nothing is open.
      if (action.notice.is === 'unknown-device') state = closed(state);
      if (action.notice.is === 'taken-again' && state.open) state = { ...state, open: { ...state.open, isTaken: true } };
      return { ...state, phase: { name: 'alone', notice: action.notice }, said: state.ended.map(endedText).join(' '), ...focusOn('result') };
    case 'look-up':
      if (!state.open) return state;
      return reduce(
        { ...state, unanswered: withAttempt(state.unanswered, state.open), ...(action.isPress && { ended: [] }) },
        { type: 'alone', notice: { is: state.open.isTaken ? 'taken-again' : 'checking', room: state.open.room } },
      );
    case 'offline': {
      const next = closed({
        ...state, outages: state.outages + 1, ...(state.open && action.outcome && { untold: { ...state.open, is: action.outcome } }),
      });
      const list = action.list && withoutMine(action.list, state.mine);
      if (!list || list.rooms.length === 0) return reduce(next, { type: 'alone', notice: { is: 'offline' } });
      // Said here only if it was not said with a list before.
      const said = state.phase.name === 'loading' ? state.ended.map(endedText).join(' ') : '';
      return { ...next, phase: { name: 'list', list, notice: { is: 'offline' } }, said, ...focusOn('result') };
    }
    case 'reconnected': {
      const list = withoutMine(action.list, state.mine);
      if (state.untold) return tell(state, state.untold, list, true);
      return { ...state, phase: { name: 'list', list, notice: { is: 'connected' } }, said: [texts.connected, ...amount(list, state.minutes)].join(' '), ...focusOn(action.focus) };
    }
    case 'book':
      if (state.phase.name !== 'list' || state.phase.notice?.is === 'offline') return state;
      return {
        ...state, phase: { name: 'booking', list: state.phase.list, room: action.room }, open: { room: action.room, minutes: state.minutes, since: action.now },
        unanswered: state.unanswered.filter((one) => mayRun(one, action.now)), ended: [], said: `${texts.booking} ${action.room.name}`, ...focusOn({ room: action.room.id }),
      };
    case 'booked':
      return {
        ...closed(state), phase: { name: 'booked', booking: action.booking }, mine: [...state.mine, action.booking],
        unanswered: state.unanswered.filter(({ room }) => room.id !== action.booking.room.id), said: '', ...focusOn('result'),
      };
    case 'not-booked':
      return {
        ...closed(state),
        phase: { name: 'list', list: withoutMine(action.list, state.mine), notice: { is: action.is, room: action.room } },
        unanswered: action.is === 'not-booked' ? state.unanswered.map((one) => (one.room.id === action.room.id ? { ...one, isDenied: true } : one)) : state.unanswered,
        said: '', ...focusOn('result'),
      };
    case 'show':
      return { ...state, phase: { name: 'booked', booking: action.booking }, ended: [], said: '', ...focusOn('result') };
    case 'ended':
      return {
        ...state,
        mine: state.mine.filter((booking) => !action.bookings.includes(booking)),
        ended: [...state.ended, ...action.bookings],
        said: action.bookings.map(endedText).join(' '),
        ...focusOn(action.focus),
      };
  }
}

/** The answer that had to wait gets its plate, above a fresh list. */
function tell(state: State, { is, room }: Untold, fresh: FreeRooms, isReconnected = false): State {
  const { untold: _untold, ...told } = state;
  const list = is === 'taken' ? without(fresh, [room.id]) : fresh;
  const isInPlace = state.phase.name === 'list' && state.phase.notice?.is === 'offline';
  const said = [...(isReconnected ? [texts.connected] : []), ...state.ended.map(endedText), ...(isReconnected && list.rooms.length > 0 ? amount(list, state.minutes) : [])];
  return { ...told, phase: { name: 'list', list, notice: { is, room, ...(isInPlace && { keepsSpace: true }) } }, said: said.join(' '), ...focusOn('result') };
}

const closed = ({ open: _open, ...state }: State): State => state;
const withAttempt = (attempts: Attempt[], one: Attempt) => [...attempts.filter(({ room }) => room.id !== one.room.id), one];
const focusOn = (on: FocusTarget | undefined) => (on ? { focus: { on } } : {});
const endedText = (booking: Booking) => texts.ended(booking.room.name);

export const without = (list: FreeRooms, ids: string[]): FreeRooms => ({
  ...list,
  rooms: list.rooms.filter(({ id }) => !ids.includes(id)),
  ...(list.shorter && { shorter: list.shorter.filter(({ id }) => !ids.includes(id)) }),
});
const withoutMine = (list: FreeRooms, mine: Booking[]) => without(list, mine.map(({ room }) => room.id));

/** How many rooms are free, as sentences. */
function amount({ rooms, shorter }: FreeRooms, minutes: Minutes): string[] {
  if (rooms.length > 0) return [`${texts.free(rooms.length, minutes)}.`];
  if (!shorter) return [`${texts.none(minutes)}.`];
  return [`${texts.none(minutes)}.`, shorter.length > 0 ? texts.shorter(shorter.length) : texts.noShorter];
}
