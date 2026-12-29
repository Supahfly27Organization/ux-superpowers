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
  /** Bookings without a certain answer whose room is free, long enough after the press. They did not work. */
  failed?: Attempt[];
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

/** A list that is older than this is loaded again when the person comes back to the app. */
export const OLD = 60_000;

/** A press on Book without a certain answer: the room may be theirs. */
export interface Attempt {
  room: Room;
  minutes: Minutes;
  /** When it was pressed. */
  since: number;
  /** The room was taken at a later try or a later look. The one who took it may be this person. */
  isTaken?: boolean;
  /** A list has shown its room as free. Still, a second try that ends with taken may be this one. */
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
  | { is: 'taken' | 'refused'; room: Room; until: number; keepsSpace?: boolean }
  /** `at`: when the server listed the room as free. A later list may not have it. */
  | { is: 'not-booked'; room: Room; until: number; at: number }
  | { is: 'offline' | 'connected' };

/** Stands alone, without a list. */
export type AloneNotice =
  /** `isReloaded`: the page was loaded again before an answer came. */
  | { is: 'checking'; room: Room; isReloaded?: boolean }
  /** `at`: when the server did not list the room as free for these minutes. Somebody has it, or its next meeting is near. */
  | { is: 'maybe-yours'; room: Room; minutes: Minutes; at: number }
  /** `unknown`: the app could not look it up. `unknown-not-let-in`: because the server does not let the person in. */
  | { is: 'taken-again' | 'unknown' | 'unknown-not-let-in'; room: Room }
  | { is: 'not-loaded' | 'not-let-in' | 'offline' };

interface Shown {
  list: FreeRooms;
  notice?: ListNotice;
}

export type Phase =
  /** `kept`: nobody pressed for the new list. The plate stays above it, and the list of before comes back if the new one does not come. */
  | { name: 'loading'; kept?: Shown }
  | { name: 'list'; list: FreeRooms; notice?: ListNotice }
  | { name: 'booking'; list: FreeRooms; room: Room }
  /** `before`: the list that stood there. Without a connection it comes back. */
  | { name: 'booked'; booking: Booking; before?: FreeRooms }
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
  /** Bookings without a certain answer, also the open one. If their room is taken, it may be this person who has it. */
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
  /** The list that nobody asked for has not come. */
  | { type: 'kept'; focus?: FocusTarget }
  /** `list`: the list from which the app knows it. */
  | { type: 'alone'; notice: AloneNotice; list?: FreeRooms }
  /** `outcome`: what the server has answered to the open booking. */
  | { type: 'offline'; list?: FreeRooms; outcome?: Untold['is'] }
  | { type: 'reconnected'; list: FreeRooms; focus?: FocusTarget }
  | { type: 'book'; room: Room; now: number }
  /** The booking got no certain answer, and the app looks up what became of it. */
  | { type: 'look-up'; isPress: boolean }
  | { type: 'booked'; booking: Booking }
  /** The server has said that somebody else has the room. A fresh list is on its way, and a plate tells it then. */
  | { type: 'lost' }
  | { type: 'not-booked'; is: 'taken' | 'not-booked' | 'refused'; room: Room; list: FreeRooms }
  | { type: 'show'; booking: Booking }
  /** `goneAt`: the server listed their rooms as free at this time. */
  | { type: 'ended'; bookings: Booking[]; goneAt?: number; focus?: FocusTarget }
  /** The time of bookings without an answer is over. */
  | { type: 'forget'; now: number };

export const endOf = ({ start, end, minutes, runsUntil }: Booking) => runsUntil ?? end ?? start + minutes * 60_000;
/** The clocks of server and device may differ. So close to its end, a booking whose room is free has ended. */
const LAST_MINUTE = 60_000;
const asGone = (booking: Booking, at: number): Ended => (endOf(booking) - at > LAST_MINUTE ? { ...booking, isGone: true } : booking);
export const wouldEnd = ({ since, minutes }: Attempt) => since + minutes * 60_000;
/** Whether a booking without an answer, if it worked, still runs. */
export const mayRun = (attempt: Attempt, now: number) => wouldEnd(attempt) > now;
/** The list from which a room can be booked now, also while a plate stays and the next list is on its way. */
export const usableList = (phase: Phase) =>
  phase.name === 'list' && phase.notice?.is !== 'offline' ? phase.list : phase.name === 'loading' ? phase.kept?.list : undefined;
export const has = ({ rooms }: FreeRooms, { id }: Room) => rooms.some((room) => room.id === id);
/** Whether somebody has the room by now. Shortly before its next meeting, a free room is in no list either. */
export const isTaken = (list: FreeRooms, { room, minutes }: Pick<Attempt, 'room' | 'minutes'>) =>
  !has(list, room) && (room.freeUntil === undefined || room.freeUntil - list.checkedAt >= minutes * 60_000);
/** Whether the plate still says something new above the next list, which nobody asked for. */
const stays = (notice: ListNotice, before: FreeRooms, { checkedAt }: FreeRooms) =>
  'room' in notice ? notice.until > checkedAt : notice.is === 'connected' && checkedAt - before.checkedAt <= OLD;
/** The rooms that may be theirs, but for the one that the plate asks about. */
export function maybeMine({ unanswered, phase }: State) {
  const asked = phase.name === 'alone' && 'room' in phase.notice ? phase.notice.room.id : undefined;
  return unanswered.filter(({ room, isDenied }) => !isDenied && room.id !== asked);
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
    phase: { name: 'loading' }, minutes: (open ?? untold)?.minutes ?? 30, mine: bookings, unanswered: open ? withOpen(unanswered, open) : unanswered, ended: [],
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
  const { gone = [], failed = [], checkedAt = 0 } = ('list' in action && action.list) || {};
  if (failed.length > 0) state = { ...state, unanswered: state.unanswered.map((one) => (failed.some((other) => isSame(other, one)) ? { ...one, isDenied: true } : one)) };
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
      const { list: before = list, notice: earlier } = (state.phase.name === 'loading' && state.phase.kept) || {};
      const isFree = earlier?.is === 'not-booked' && (has(list, earlier.room) || failed.some(({ room }) => room.id === earlier.room.id));
      const notice = isFree ? { ...earlier, at: list.checkedAt } : earlier;
      const isStaying = notice && stays(notice, before, list);
      if (isStaying && notice.is === 'not-booked' && !isFree && isTaken(list, { room: notice.room, minutes: state.minutes })) {
        return reduce(state, { type: 'alone', notice: { is: 'taken-again', room: notice.room } });
      }
      // The button to try again goes with the room.
      const isButtonGone = isStaying && notice.is !== 'taken' && 'room' in notice && !has(list, notice.room);
      const focus = action.focus ?? (action.isOnPlate && notice ? (!isStaying ? 'title' : isButtonGone ? 'result' : undefined) : undefined);
      const said = [action.isReconnected && texts.connected, ...state.ended.map(endedText), ...amount(list, state.minutes)];
      return { ...state, phase: { name: 'list', list, ...(isStaying && { notice }) }, said: said.filter(Boolean).join(' '), ...focusOn(focus) };
    }
    case 'kept': {
      const kept = state.phase.name === 'loading' ? state.phase.kept : undefined;
      return kept ? { ...state, phase: { name: 'list', ...kept }, said: state.ended.map(endedText).join(' '), ...focusOn(action.focus) } : state;
    }
    case 'alone':
      if (action.notice.is === 'taken-again') {
        // The question is about the earlier try from now on.
        const { id } = action.notice.room;
        const earlier = state.unanswered.find(({ room }) => room.id === id);
        if (earlier) {
          const { isDenied: _isDenied, ...open } = earlier;
          state = { ...state, open: { ...open, isTaken: true }, unanswered: withAttempt(state.unanswered, open) };
        }
      }
      return { ...state, phase: { name: 'alone', notice: action.notice }, said: state.ended.map(endedText).join(' '), ...focusOn('result') };
    case 'look-up':
      if (!state.open) return state;
      return reduce(
        { ...state, unanswered: withOpen(state.unanswered, state.open), ...(action.isPress && { ended: [] }) },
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
        ...closed(state), phase: { name: 'booked', booking: action.booking, ...listBefore(state.phase) }, mine: [...state.mine, action.booking],
        unanswered: state.unanswered.filter(({ room }) => room.id !== action.booking.room.id), said: '', ...focusOn('result'),
      };
    case 'lost': {
      const { open, ...rest } = state;
      return open ? { ...rest, untold: { ...open, is: 'taken' } } : state;
    }
    case 'not-booked': {
      const list = withoutMine(action.list, state.mine);
      const { untold, ...rest } = closed(state);
      const attempt = state.open ?? untold;
      const about = { room: action.room, until: attempt ? wouldEnd(attempt) : 0 };
      return {
        ...rest, phase: { name: 'list', list, notice: action.is === 'not-booked' ? { is: action.is, ...about, at: list.checkedAt } : { is: action.is, ...about } },
        unanswered: action.is === 'not-booked' ? state.unanswered.map((one) => (one.room.id === action.room.id ? { ...one, isDenied: true } : one)) : state.unanswered,
        // The plate is read out by itself.
        said: found.length > 0 ? [...found.map(endedText), ...amount(list, state.minutes)].join(' ') : '', ...focusOn('result'),
      };
    }
    case 'show':
      return { ...state, phase: { name: 'booked', booking: action.booking, ...listBefore(state.phase) }, ended: [], said: '', ...focusOn('result') };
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
    case 'forget':
      return { ...state, unanswered: state.unanswered.filter((one) => mayRun(one, action.now)) };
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

const keptOf = (phase: Phase): Shown | undefined =>
  phase.name === 'loading' ? phase.kept : phase.name === 'list' ? { list: phase.list, ...(phase.notice && { notice: phase.notice }) } : undefined;
const listBefore = (phase: Phase) => {
  const before = phase.name === 'loading' ? phase.kept?.list : 'list' in phase ? phase.list : undefined;
  return before && { before };
};
const closed = ({ open: _open, ...state }: State): State => state;
const isSame = (one: Attempt, other: Attempt) => one.room.id === other.room.id && one.since === other.since;
/** Once the room is known to be taken, the open question is about a try that is there already. */
const withOpen = (attempts: Attempt[], open: Attempt) => (open.isTaken ? attempts : withAttempt(attempts, open));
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
