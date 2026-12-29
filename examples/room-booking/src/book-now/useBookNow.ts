import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import { bookRoom, PATIENCE, readFreeRooms, type Minutes, type Room } from '../api/server.ts';
import { findRooms, goneIn } from './findRooms.ts';
import { keep, kept } from './keep.ts';
import { endOf, mayRun, reduce, startState, usableList, without, type Attempt, type Booking, type FocusTarget, type FreeRooms } from './state.ts';
import { pause, useConnection } from './useConnection.ts';

/** A list that is older than this is loaded again when the person comes back to the app. */
const OLD = 60_000;
/** After a 409 the person waits at most this long for a fresh list. */
const SHORT_PATIENCE = 5_000;
/** A booking without an answer can still arrive. Until its time is over, the app looks this often if the room goes. */
const WHILE_AT_WORK = 2_000;
/** A return to the app can be told by two events at once. One question is enough. */
const AT_ONCE = 1_000;

/** The state of the screen, and everything that a person or the outside world can do to it. */
export function useBookNow() {
  const [state, dispatch] = useReducer(reduce, undefined, () => startState(kept(Date.now())));
  const { phase, minutes, mine, open, unanswered, untold } = state;
  // Each request for the list ends the one before: an answer counts only while its run is the current one.
  const run = useRef(0);
  // Set in the same moment as the press, before React has drawn the next screen.
  const isBooking = useRef(false);
  // When the app has last asked if the bookings still exist.
  const checkedMine = useRef(-AT_ONCE);

  const isUnknown = phase.name === 'alone' && (phase.notice.is === 'unknown' || phase.notice.is === 'unknown-refused');
  const isNoConnection = 'notice' in phase && phase.notice?.is === 'offline';
  const { isOffline, isReaching, begin, reach } = useConnection({
    run, isNoConnection, isUnknown,
    onLost: () => {
      if (phase.name !== 'list' || isNoConnection) return;
      run.current += 1;
      dispatch({ type: 'offline', list: phase.list });
    },
    lookAgain: () => {
      if (isNoConnection && !isReaching()) void reconnect();
      if (isUnknown && open) void lookUp(open, { isQuiet: true });
    },
  });

  /** `room` is the ID of the room whose button has the focus. It gets it back with the new list. */
  async function load(next: Minutes, { isPress, focus, room }: { isPress: boolean; focus?: FocusTarget; room?: string }) {
    const current = ++run.current;
    const before = phase.name === 'list' && next === minutes ? phase.list : undefined;
    begin();
    dispatch({ type: 'load', minutes: next, isPress, focus });
    const found = await findRooms(next, mine);
    if (run.current !== current) return;
    if (found.is === 'list') {
      // Unless the person has moved the focus in the meantime.
      const isWaiting = room !== undefined && document.activeElement === document.body;
      const target = isWaiting ? focusOnRoom(found.list, room) : isOnShow(found.list.gone) ? 'title' : undefined;
      if (isOffline()) dispatch({ type: 'offline', list: found.list });
      else dispatch({ type: 'loaded', list: found.list, focus: target, isOnPlate: isOnPlate() });
    } else if (found.is === 'offline') dispatch({ type: 'offline', list: before });
    else dispatch({ type: 'alone', notice: { is: found.is === 'unknown-device' ? 'unknown-device' : 'not-loaded' } });
  }

  async function book(room: Room) {
    const before = usableList(phase);
    if (!before || isBooking.current) return;
    isBooking.current = true;
    begin();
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
      const found = await findRooms(minutes, mine, SHORT_PATIENCE);
      const list = without(found.is === 'list' ? found.list : before, [room.id]);
      dispatch(found.is === 'offline' || isOffline() ? { type: 'offline', list, outcome: 'taken' } : { type: 'not-booked', is: 'taken', room, list });
    } else if (answer.is === 'refused') {
      dispatch(isOffline() ? { type: 'offline', list: before, outcome: 'refused' } : { type: 'not-booked', is: 'refused', room, list: before });
    } else if (answer.is === 'unknown-device') {
      dispatch({ type: 'alone', notice: { is: 'unknown-device' } });
    } else {
      dispatch({ type: 'look-up', isPress: false });
      await lookUp(attempt);
    }
    isBooking.current = false;
  }

  /** Finds out what became of a booking without an answer, as far as the free rooms tell. */
  async function lookUp(attempt: Attempt, { isQuiet = false } = {}) {
    if (isOver(attempt)) return;
    const { room, minutes, since } = attempt;
    const current = ++run.current;
    let isSaid = !isQuiet;
    begin();
    for (;;) {
      const asked = Date.now();
      const found = await findRooms(minutes, mine);
      if (run.current !== current) return;
      const isGone = isOffline();
      if (found.is === 'list' && !isGone && found.list.rooms.some(({ id }) => id === room.id)) {
        // However fast the failure came, the server may still be at work. A list from before its time is over proves nothing.
        const rest = since + PATIENCE - asked;
        if (rest <= 0) return dispatch({ type: 'not-booked', is: 'not-booked', room, list: found.list });
        if (!isSaid) dispatch({ type: 'alone', notice: { is: 'checking', room } });
        isSaid = true;
        await pause(Math.min(rest, WHILE_AT_WORK));
        if (run.current !== current) return;
        continue;
      }
      // Without a connection it is looked up again, before anybody can try the room again.
      const is = isGone ? 'unknown' : found.is === 'list' ? 'maybe-yours' : found.is === 'unknown-device' ? 'unknown-refused' : 'unknown';
      // Nobody asked: a plate that says why the app does not know stays, unless there is something new to say.
      const isNothingNew = !isSaid && (is === 'unknown' || (phase.name === 'alone' && phase.notice.is === is));
      if (!isNothingNew) dispatch({ type: 'alone', notice: { is, room }, ...(found.is === 'list' && { list: found.list }) });
      return;
    }
  }

  /** Even if it had worked, this booking would have ended by now. Then there is no question left, and the free rooms come back. */
  function isOver(attempt: Attempt) {
    if (mayRun(attempt, Date.now())) return false;
    void load(minutes, { isPress: false, focus: 'title' });
    return true;
  }

  /** What stands there now goes, and the open question comes back. */
  function askAgain(attempt: Attempt, isPress = true) {
    if (isOver(attempt)) return;
    dispatch({ type: 'look-up', isPress });
    if (attempt.isTaken) run.current += 1;
    else void lookUp(attempt);
  }

  async function reconnect() {
    const found = await reach(() => findRooms(minutes, mine));
    if (!found) return;
    if (found.is !== 'list') return dispatch({ type: 'alone', notice: { is: found.is === 'unknown-device' ? 'unknown-device' : 'not-loaded' } });
    const room = focusedRoom();
    const isLost = isOnShow(found.list.gone) || (phase.name !== 'list' && (isOnPlate() || document.activeElement === document.body));
    const focus = isLost ? 'title' : phase.name === 'list' && room !== undefined ? focusOnRoom(found.list, room) : undefined;
    if (phase.name === 'list') dispatch({ type: 'reconnected', list: found.list, focus });
    else dispatch({ type: 'loaded', list: found.list, isReconnected: true, focus });
  }

  /** Nobody pressed for it: a plate above the list stays, and so does the focus, as far as its place is still there. */
  function reload() {
    const room = focusedRoom();
    // The note that no room is free goes now, and takes its buttons with it.
    const isGoing = isOnNoRoom();
    void load(minutes, { isPress: false, ...(room !== undefined && { room }), ...(isGoing && { focus: 'title' }) });
  }

  /** A booking can be cancelled elsewhere, as in Outlook. Without an answer, all stays as it is. */
  async function checkMine() {
    if (mine.length === 0 || performance.now() - checkedMine.current < AT_ONCE) return;
    checkedMine.current = performance.now();
    const answer = await readFreeRooms(30);
    if (answer.is === 'rooms') onGone(goneIn(answer.rooms, mine));
  }

  /** What stands there about these bookings is not true any more. */
  function settle(bookings: Booking[], goneAt?: number) {
    if (bookings.length === 0) return;
    const isOpen = shown !== undefined && bookings.includes(shown);
    dispatch({ type: 'ended', bookings, ...(goneAt !== undefined && { goneAt }), ...(isOnShow(bookings) && { focus: 'title' }) });
    if (isOpen && open) askAgain(open, false);
    else if (isOpen) void load(minutes, { isPress: false, focus: 'title' });
    // The room is free, and belongs in the list. Until the new one is there, nothing can be pressed by mistake.
    else if (goneAt !== undefined && phase.name === 'list' && !isNoConnection) reload();
  }

  const onStart = useEffectEvent(() => {
    if (phase.name === 'loading') void load(minutes, { isPress: false });
    else if (phase.name === 'alone' && open && !open.isTaken) void lookUp(open);
    else void checkMine();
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
    settle(mine.filter((booking) => endOf(booking) <= Date.now()));
  });
  const onGone = useEffectEvent((bookings: Booking[]) => {
    // Below the sign of another room, nobody would see it. The next list finds it again.
    if (shown && !bookings.includes(shown)) return;
    settle(mine.filter((booking) => bookings.includes(booking)), Date.now());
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
    if (phase.name === 'alone' && open && isOver(open)) return;
    // It may also have slept through the return of the connection.
    if (isNoConnection && navigator.onLine) void reconnect();
    if (isNoConnection) return;
    if (phase.name === 'list' && Date.now() - phase.list.checkedAt > OLD) reload();
    else void checkMine();
  });
  const onFocus = useEffectEvent(() => void checkMine());
  useEffect(() => {
    // Each listener reads the state of the moment in which it is called.
    const returned = () => onReturn();
    // From another window beside this one, which was in sight all the time.
    const focused = () => onFocus();
    document.addEventListener('visibilitychange', returned);
    window.addEventListener('focus', focused);
    return () => {
      document.removeEventListener('visibilitychange', returned);
      window.removeEventListener('focus', focused);
    };
  }, []);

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
/** Whether the focus is there, or on a button of it. */
const isOnPlate = () => Boolean(document.activeElement?.closest('.notice'));
const isOnNoRoom = () => Boolean(document.activeElement?.closest('.no-room'));
const isOnShow = (bookings: Booking[] = []) => bookings.some(({ room }) => focused() === `show-${room.id}`);
const focusedRoom = () => /^room-(.*)$/s.exec(focused() ?? '')?.[1];
const focusOnRoom = ({ rooms }: FreeRooms, room: string): FocusTarget => (rooms.some(({ id }) => id === room) ? { room } : 'title');
