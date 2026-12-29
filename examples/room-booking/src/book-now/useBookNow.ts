import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import { bookRoom, PATIENCE, readFreeRooms, type Minutes, type Room, type RoomsAnswer } from '../api/server.ts';
import { keep, kept } from './keep.ts';
import { endOf, mayRun, reduce, startState, without, type Attempt, type Booking, type FocusTarget, type FreeRooms } from './state.ts';

/** A list that is older than this is loaded again when the person comes back to the app. */
const OLD = 60_000;
/** After a 409 the person waits at most this long for a fresh list. */
const SHORT_PATIENCE = 5_000;
/** While nobody knows if a booking worked, or there is no connection, the app looks again this often. */
const LOOK_AGAIN = 10_000;
/** After a reload the server may still be at work. Until its time is over, the app looks this often if the room goes. */
const WHILE_AT_WORK = 2_000;
/** A phone reports the connection before it can be used. */
const TRIES = 4;
const BETWEEN_TRIES = 1_500;

const pause = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));

type Found = { is: 'list'; list: FreeRooms } | Exclude<RoomsAnswer, { is: 'rooms' }>;

async function findRooms(minutes: Minutes, patience = PATIENCE): Promise<Found> {
  const answer = await readFreeRooms(minutes, patience);
  if (answer.is !== 'rooms') return answer;
  const list: FreeRooms = { rooms: answer.rooms, checkedAt: Date.now() };
  if (minutes === 60 && list.rooms.length === 0) {
    const half = await readFreeRooms(30, patience);
    if (half.is === 'rooms') list.shorter = half.rooms;
  }
  return { is: 'list', list };
}

/** The state of the screen, and everything that a person or the outside world can do to it. */
export function useBookNow() {
  const [state, dispatch] = useReducer(reduce, undefined, () => startState(kept(Date.now())));
  const { phase, minutes, mine, open, unanswered, untold } = state;
  // Each request for the list ends the one before: an answer counts only while its run is the current one.
  const run = useRef(0);
  // Set in the same moment as the press, before React has drawn the next screen.
  const isBooking = useRef(false);
  // The run that tries to reconnect.
  const reconnecting = useRef(0);
  // The connection has gone since the last request started, and has not come back. What the browser says of the connection can
  // be wrong, so an answer of the server counts more than `navigator.onLine` alone.
  const isCut = useRef(false);
  const isOffline = () => isCut.current && !navigator.onLine;

  /** `room` is the ID of the room whose button has the focus. It gets it back with the new list. */
  async function load(next: Minutes, { isPress, focus, room }: { isPress: boolean; focus?: FocusTarget; room?: string }) {
    const current = ++run.current;
    const before = phase.name === 'list' && next === minutes ? phase.list : undefined;
    isCut.current = false;
    dispatch({ type: 'load', minutes: next, isPress, focus });
    const found = await findRooms(next);
    if (run.current !== current) return;
    if (found.is === 'list') {
      // Unless the person has moved the focus in the meantime.
      const isWaiting = room !== undefined && document.activeElement === document.body;
      if (isOffline()) dispatch({ type: 'offline', list: found.list });
      else dispatch({ type: 'loaded', list: found.list, ...(isWaiting && { focus: focusOnRoom(found.list, room) }) });
    } else if (found.is === 'offline') dispatch({ type: 'offline', list: before });
    else dispatch({ type: 'alone', notice: { is: found.is === 'unknown-device' ? 'unknown-device' : 'not-loaded' } });
  }

  async function book(room: Room) {
    if (phase.name !== 'list' || phase.notice?.is === 'offline' || isBooking.current) return;
    isBooking.current = true;
    isCut.current = false;
    run.current += 1;
    const attempt: Attempt = { room, minutes, since: Date.now() };
    dispatch({ type: 'book', room, now: attempt.since });
    const answer = await bookRoom(room.id, minutes);
    if (answer.is === 'booked') {
      const now = Date.now();
      const { end, ahead = 0 } = answer;
      const { start = now - ahead } = answer;
      const booking: Booking = { room, minutes, start, ...(end !== undefined && { end }) };
      const until = endOf(booking) + ahead;
      // The server has just confirmed it. If it would be over all the same, the clock of the device is wrong.
      if (ahead !== 0 || until <= now) booking.runsUntil = until > now ? until : now + endOf(booking) - start;
      dispatch({ type: 'booked', booking });
    } else if (answer.is === 'taken' && unanswered.some((earlier) => earlier.room.id === room.id && mayRun(earlier, attempt.since))) {
      dispatch({ type: 'alone', notice: { is: 'taken-again', room } });
    } else if (answer.is === 'taken') {
      const found = await findRooms(minutes, SHORT_PATIENCE);
      const list = without(found.is === 'list' ? found.list : phase.list, [room.id]);
      dispatch(found.is === 'offline' || isOffline() ? { type: 'offline', list, outcome: 'taken' } : { type: 'not-booked', is: 'taken', room, list });
    } else if (answer.is === 'refused') {
      dispatch(isOffline() ? { type: 'offline', list: phase.list, outcome: 'refused' } : { type: 'not-booked', is: 'refused', room, list: phase.list });
    } else if (answer.is === 'unknown-device') {
      dispatch({ type: 'alone', notice: { is: 'unknown-device' } });
    } else {
      dispatch({ type: 'look-up', isPress: false });
      await lookUp(attempt);
    }
    isBooking.current = false;
  }

  /** Finds out what became of a booking without an answer, as far as the free rooms tell. */
  async function lookUp({ room, minutes, since, isReloaded }: Attempt, { isQuiet = false } = {}) {
    const current = ++run.current;
    isCut.current = false;
    for (;;) {
      const asked = Date.now();
      const found = await findRooms(minutes);
      if (run.current !== current) return;
      const isGone = isOffline();
      if (found.is === 'list' && !isGone && found.list.rooms.some(({ id }) => id === room.id)) {
        const rest = since + PATIENCE - asked;
        if (!isReloaded || rest <= 0) return dispatch({ type: 'not-booked', is: 'not-booked', room, list: found.list });
        await pause(Math.min(rest, WHILE_AT_WORK));
        if (run.current !== current) return;
        continue;
      }
      // Without a connection it is looked up again, before anybody can try the room again.
      const is = isGone ? 'unknown' : found.is === 'list' ? 'maybe-yours' : found.is === 'unknown-device' ? 'unknown-refused' : 'unknown';
      // Nobody asked: a plate that says why the app does not know stays, unless there is something new to say.
      const isNothingNew = isQuiet && (is === 'unknown' || (phase.name === 'alone' && phase.notice.is === is));
      if (!isNothingNew) dispatch({ type: 'alone', notice: { is, room } });
      return;
    }
  }

  /** What stands there now goes, and the open question comes back. */
  function askAgain(attempt: Attempt, isPress = true) {
    dispatch({ type: 'look-up', isPress });
    if (attempt.isTaken) run.current += 1;
    else void lookUp(attempt);
  }

  async function reconnect() {
    const current = ++run.current;
    isCut.current = false;
    reconnecting.current = current;
    for (let attempt = 1; ; attempt += 1) {
      const found = await findRooms(minutes);
      if (run.current !== current) return;
      // It has gone again in the meantime.
      if (isOffline()) break;
      if (found.is === 'list') {
        const room = focusedRoom();
        if (phase.name === 'list') dispatch({ type: 'reconnected', list: found.list, ...(room !== undefined && { focus: focusOnRoom(found.list, room) }) });
        else dispatch({ type: 'loaded', list: found.list, isReconnected: true, ...((isOnPlate() || document.activeElement === document.body) && { focus: 'title' }) });
        return;
      }
      if (!navigator.onLine) break;
      if (attempt === TRIES || found.is === 'unknown-device') {
        dispatch({ type: 'alone', notice: { is: found.is === 'unknown-device' ? 'unknown-device' : 'not-loaded' } });
        return;
      }
      await pause(BETWEEN_TRIES);
      if (run.current !== current) return;
    }
    reconnecting.current = 0;
  }

  const onStart = useEffectEvent(() => {
    if (phase.name === 'loading') void load(minutes, { isPress: false });
    if (phase.name === 'alone' && open && !open.isTaken) void lookUp(open);
  });
  useEffect(() => {
    onStart();
    return () => {
      run.current += 1;
    };
  }, []);

  const shown = phase.name === 'booked' ? phase.booking : undefined;
  useEffect(() => keep({ bookings: mine, unanswered, ...(shown && { shown }), ...(open && { open }), ...(untold && { untold }) }), [mine, shown, open, unanswered, untold]);

  const endBookings = useEffectEvent(() => {
    const bookings = mine.filter((booking) => endOf(booking) <= Date.now());
    if (bookings.length === 0) return;
    const isOpen = shown !== undefined && bookings.includes(shown);
    const isOnShow = bookings.some(({ room }) => focused() === `show-${room.id}`);
    dispatch({ type: 'ended', bookings, ...(isOnShow && { focus: 'title' }) });
    if (isOpen && open) askAgain(open, false);
    else if (isOpen) void load(minutes, { isPress: false, focus: 'title' });
  });
  const nextEnd = Math.min(...mine.map(endOf));
  useEffect(() => {
    if (nextEnd === Infinity) return;
    let timer: ReturnType<typeof setTimeout>;
    // A timer can fire before the clock has got there. Then it waits for the rest.
    const wait = () => {
      const rest = nextEnd - Date.now();
      if (rest <= 0) endBookings();
      else timer = setTimeout(wait, rest);
    };
    wait();
    return () => clearTimeout(timer);
  }, [nextEnd]);

  const onReturn = useEffectEvent(() => {
    if (document.visibilityState !== 'visible') return;
    // A phone may have stopped the timer while the app was in the background.
    endBookings();
    const notice = 'notice' in phase ? phase.notice : undefined;
    // It may also have slept through the return of the connection.
    if (notice?.is === 'offline' && navigator.onLine) void reconnect();
    if (phase.name !== 'list' || notice?.is === 'offline' || Date.now() - phase.list.checkedAt <= OLD) return;
    const room = focusedRoom();
    // A plate, or the note that no room is free, goes now and takes its buttons with it.
    const isGoing = isOnPlate();
    void load(minutes, { isPress: false, ...(room !== undefined && { room }), ...(isGoing && { focus: 'title' }) });
  });
  const onOffline = useEffectEvent(() => {
    isCut.current = true;
    if (phase.name !== 'list' || phase.notice?.is === 'offline') return;
    run.current += 1;
    dispatch({ type: 'offline', list: phase.list });
  });
  const isUnknown = phase.name === 'alone' && (phase.notice.is === 'unknown' || phase.notice.is === 'unknown-refused');
  const isNoConnection = 'notice' in phase && phase.notice?.is === 'offline';
  const lookAgain = useEffectEvent(() => {
    if (isNoConnection && reconnecting.current !== run.current) void reconnect();
    if (isUnknown && open) void lookUp(open, { isQuiet: true });
  });
  const onOnline = useEffectEvent(() => {
    isCut.current = false;
    reconnecting.current = 0;
    lookAgain();
  });
  useEffect(() => {
    const listeners = [[document, 'visibilitychange', onReturn], [window, 'offline', onOffline], [window, 'online', onOnline]] as const;
    // Each listener reads the state of the moment in which it is called.
    const removers = listeners.map(([target, name, react]) => {
      const listener = () => react();
      target.addEventListener(name, listener);
      return () => target.removeEventListener(name, listener);
    });
    return () => removers.forEach((remove) => remove());
  }, []);
  useEffect(() => {
    if (!isUnknown && !isNoConnection) return;
    // The connection may have come back in the moment in which this plate appeared. The timer finds everything else.
    if (navigator.onLine && isNoConnection) lookAgain();
    const timer = setInterval(lookAgain, LOOK_AGAIN);
    return () => clearInterval(timer);
  }, [isUnknown, isNoConnection]);

  return {
    state,
    choose: (next: Minutes) => void load(next, { isPress: true }),
    checkAgain: () => void load(minutes, { isPress: true }),
    /** From a plate that stands alone. Whoever presses it knows of the open question. */
    backToList: () => void load(minutes, { isPress: true, focus: 'title' }),
    showShorter: () => void load(30, { isPress: true, focus: 'minutes' }),
    book: (room: Room) => void book(room),
    closeSign: () => (open ? askAgain(open) : void load(minutes, { isPress: true, focus: 'title' })),
    lookUp: () => open && askAgain(open),
    show: (booking: Booking) => {
      if (isBooking.current) return;
      run.current += 1;
      dispatch({ type: 'show', booking });
    },
  };
}

/** The name in `data-focus` of the control that has the focus. */
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.focus;
/** Whether the focus is on a plate or the note that no room is free, or on one of their buttons. */
const isOnPlate = () => Boolean(document.activeElement?.closest('.notice, .no-room'));
const focusedRoom = () => /^room-(.*)$/s.exec(focused() ?? '')?.[1];
const focusOnRoom = ({ rooms }: FreeRooms, room: string): FocusTarget => (rooms.some(({ id }) => id === room) ? { room } : 'title');
