import type { Minutes, Room } from '../api/server.ts';
import { texts } from './texts.ts';

/** The answer of the server about free rooms, and when it was true. */
export interface FreeRooms {
  rooms: Room[];
  /** Only when nothing is free for 60 minutes: the rooms that are free for 30. */
  shorter?: Room[];
  checkedAt: number;
  /** Bookings that were confirmed before this list was asked for, and whose room is free all the same. They were cancelled elsewhere. */
  gone?: Booking[];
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

/** A booking that does not run any more. */
export interface Ended extends Booking {
  /** Long before its time: the server lists its room as free again. */
  isGone?: boolean;
}

/** A press on Book without a certain answer: the room may be theirs. */
export interface Attempt {
  room: Room;
  minutes: Minutes;
  /** When it was pressed. */
  since: number;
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
  /** `until`: when the booking would have ended. After that, what became of it is no news. */
  | { is: 'taken' | 'not-booked' | 'refused'; room: Room; until: number; keepsSpace?: boolean }
  | { is: 'offline' | 'connected' };

/** Stands alone, without a list. */
export type AloneNotice =
  /** `isReloaded`: the page was loaded again before an answer came. */
  | { is: 'checking'; room: Room; isReloaded?: boolean }
  /** `unknown`: the server cannot be reached. `unknown-refused`: it does not know the device. */
  | { is: 'maybe-yours' | 'taken-again' | 'unknown' | 'unknown-refused'; room: Room }
  | { is: 'not-loaded' | 'unknown-device' | 'offline' };

export type Phase =
  /** `kept`: nobody pressed for the new list, so the plate stays above it. With the list of before, as long as the new one is not there. */
  | { name: 'loading'; kept?: { list: FreeRooms; notice: ListNotice } }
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
  /** Bookings that have ended or are gone, until the next press. */
  ended: Ended[];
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
  /** `isOnPlate`: the focus is on the plate above the list. */
  | { type: 'loaded'; list: FreeRooms; focus?: FocusTarget; isReconnected?: boolean; isOnPlate?: boolean }
  /** `list`: the list from which the app knows it. */
  | { type: 'alone'; notice: AloneNotice; list?: FreeRooms }
  /** `outcome`: what the server has answered to the open booking. */
  | { type: 'offline'; list?: FreeRooms; outcome?: Untold['is'] }
  | { type: 'reconnected'; list: FreeRooms; focus?: FocusTarget }
  | { type: 'book'; room: Room; now: number }
  /** The booking got no certain answer, and the app looks up what became of it. */
  | { type: 'look-up'; isPress: boolean }
  | { type: 'booked'; booking: Booking }
  | { type: 'not-booked'; is: 'taken' | 'not-booked' | 'refused'; room: Room; list: FreeRooms }
  | { type: 'show'; booking: Booking }
  /** `goneAt`: the server listed their rooms as free at this time. */
  | { type: 'ended'; bookings: Booking[]; goneAt?: number; focus?: FocusTarget };

export const endOf = ({ start, end, minutes, runsUntil }: Booking) => runsUntil ?? end ?? start + minutes * 60_000;
/** The clocks of server and device may differ. So close to its end, a booking whose room is free has ended. */
const LAST_MINUTE = 60_000;
const asGone = (booking: Booking, at: number): Ended => (endOf(booking) - at > LAST_MINUTE ? { ...booking, isGone: true } : booking);
const wouldEnd = ({ since, minutes }: Attempt) => since + minutes * 60_000;
/** Whether a booking without an answer, if it worked, still runs. */
export const mayRun = (attempt: Attempt, now: number) => wouldEnd(attempt) > now;
/** The list from which a room can be booked now, also while a plate stays and the next list is on its way. */
export const usableList = (phase: Phase) =>
  phase.name === 'list' && phase.notice?.is !== 'offline' ? phase.list : phase.name === 'loading' ? phase.kept?.list : undefined;
/** Whether the plate still fits a new list. */
function isStillTrue(notice: ListNotice, { rooms, checkedAt }: FreeRooms) {
  if (!('room' in notice)) return notice.is === 'connected';
  const isFree = rooms.some(({ id }) => id === notice.room.id);
  return notice.until > checkedAt && (notice.is === 'refused' || isFree === (notice.is === 'not-booked'));
}

export interface Kept {
  bookings: Booking[];
  /** The booking whose sign is open. */
  shown?: Booking;
  open?: Attempt;
  unanswered: Attempt[];
  untold?: Untold;
}

export function startState({ bookings, shown, open, unanswered, untold }: Kept): State {
  const state: State = {
    phase: { name: 'loading' }, minutes: (open ?? untold)?.minutes ?? 30, mine: bookings, unanswered: open ? withAttempt(unanswered, open) : unanswered, ended: [],
    outages: 0, said: '',
    ...(open && { open }), ...(untold && { untold }),
  };
  if (shown) return { ...state, phase: { name: 'booked', booking: shown }, ...focusOn('result') };
  if (open) {
    const notice: AloneNotice = open.isTaken ? { is: 'taken-again', room: open.room } : { is: 'checking', room: open.room, isReloaded: true };
    return { ...state, phase: { name: 'alone', notice }, ...focusOn('result') };
  }
  return { ...state, said: texts.looking };
}

export function reduce(state: State, action: Action): State {
  // Hours later, what became of a booking is no news, and its room may be free again.
  if ('list' in action && action.list && state.untold && !mayRun(state.untold, action.list.checkedAt)) {
    const { untold: _untold, ...rest } = state;
    state = rest;
  }
  const { gone = [], checkedAt = 0 } = ('list' in action && action.list) || {};
  const found = state.mine.filter((booking) => gone.includes(booking)).map((booking) => asGone(booking, checkedAt));
  if (found.length > 0) state = { ...state, mine: state.mine.filter((booking) => !gone.includes(booking)), ended: [...state.ended, ...found] };
  switch (action.type) {
    case 'load': {
      const kept = action.isPress ? undefined : keptOf(state.phase);
      return {
        ...closed(state), phase: { name: 'loading', ...(kept && { kept }) }, minutes: action.minutes, ended: action.isPress ? [] : state.ended, said: texts.looking,
        ...focusOn(action.focus),
      };
    }
    case 'loaded': {
      const list = withoutMine(action.list, state.mine);
      if (state.untold) return tell(state, state.untold, list, action.isReconnected);
      const notice = state.phase.name === 'loading' ? state.phase.kept?.notice : undefined;
      const stays = notice && isStillTrue(notice, list);
      const focus = action.focus ?? (notice && !stays && action.isOnPlate ? 'title' : undefined);
      const said = [action.isReconnected && texts.connected, ...state.ended.map(endedText), ...amount(list, state.minutes)];
      return { ...state, phase: { name: 'list', list, ...(stays && { notice }) }, said: said.filter(Boolean).join(' '), ...focusOn(focus) };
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
      return { ...state, phase: { name: 'list', list, notice: { is: 'connected' } }, said: [texts.connected, ...state.ended.map(endedText), ...amount(list, state.minutes)].join(' '), ...focusOn(action.focus) };
    }
    case 'book': {
      const list = usableList(state.phase);
      if (!list) return state;
      return {
        ...state, phase: { name: 'booking', list, room: action.room }, open: { room: action.room, minutes: state.minutes, since: action.now },
        unanswered: state.unanswered.filter((one) => mayRun(one, action.now)), ended: [], said: `${texts.booking} ${action.room.name}`, ...focusOn({ room: action.room.id }),
      };
    }
    case 'booked':
      return {
        ...closed(state), phase: { name: 'booked', booking: action.booking }, mine: [...state.mine, action.booking],
        unanswered: state.unanswered.filter(({ room }) => room.id !== action.booking.room.id), said: '', ...focusOn('result'),
      };
    case 'not-booked': {
      const list = withoutMine(action.list, state.mine);
      return {
        ...closed(state), phase: { name: 'list', list, notice: { is: action.is, room: action.room, until: state.open ? wouldEnd(state.open) : 0 } },
        unanswered: action.is === 'not-booked' ? state.unanswered.map((one) => (one.room.id === action.room.id ? { ...one, isDenied: true } : one)) : state.unanswered,
        // The plate is read out by itself.
        said: found.length > 0 ? [...found.map(endedText), ...amount(list, state.minutes)].join(' ') : '', ...focusOn('result'),
      };
    }
    case 'show':
      return { ...state, phase: { name: 'booked', booking: action.booking }, ended: [], said: '', ...focusOn('result') };
    case 'ended': {
      const { bookings, goneAt } = action;
      const ended = goneAt === undefined ? bookings : bookings.map((booking) => asGone(booking, goneAt));
      return {
        ...state,
        mine: state.mine.filter((booking) => !bookings.includes(booking)),
        ended: [...state.ended, ...ended],
        said: ended.map(endedText).join(' '),
        ...focusOn(action.focus),
      };
    }
  }
}

/** The answer that had to wait gets its plate, above a fresh list. */
function tell(state: State, untold: Untold, fresh: FreeRooms, isReconnected = false): State {
  const { untold: _untold, ...told } = state;
  const { is, room } = untold;
  const list = is === 'taken' ? without(fresh, [room.id]) : fresh;
  const isInPlace = state.phase.name === 'list' && state.phase.notice?.is === 'offline';
  const said = [...(isReconnected ? [texts.connected] : []), ...state.ended.map(endedText), ...(isReconnected && list.rooms.length > 0 ? amount(list, state.minutes) : [])];
  return { ...told, phase: { name: 'list', list, notice: { is, room, until: wouldEnd(untold), ...(isInPlace && { keepsSpace: true }) } }, said: said.join(' '), ...focusOn('result') };
}

const keptOf = (phase: Phase) =>
  phase.name === 'loading' ? phase.kept : phase.name === 'list' && phase.notice ? { list: phase.list, notice: phase.notice } : undefined;
const closed = ({ open: _open, ...state }: State): State => state;
const withAttempt = (attempts: Attempt[], one: Attempt) => [...attempts.filter(({ room }) => room.id !== one.room.id), one];
const focusOn = (on: FocusTarget | undefined) => (on ? { focus: { on } } : {});
export const endedText = ({ room, isGone }: Ended) => (isGone ? texts.gone(room.name) : texts.ended(room.name));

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
