import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import { bookRoom, PATIENCE, readFreeRooms, type Minutes, type Room } from '../api/server.ts';
import { failedIn, findRooms, goneIn, has } from './findRooms.ts';
import { keep, kept } from './keep.ts';
import {
  endOf, maybeMine, mayRun, OLD, reduce, startState, usableList, without, wouldEnd, type Attempt, type Booking, type FocusTarget, type FreeRooms,
} from './state.ts';
import { pause, useConnection } from './useConnection.ts';

/** After a 409 the person waits at most this long for a fresh list. */
const SHORT_PATIENCE = 5_000;
/** A booking without an answer can still arrive. Until its time is over, the app looks this often if the room goes. */
const WHILE_AT_WORK = 2_000;
/** A return to the app can be told by two events at once. One question is enough. */
const AT_ONCE = 1_000;

export type Actions = ReturnType<typeof useBookNow>;

/** The state of the screen, and everything that a person or the outside world can do to it. */
export function useBookNow() {
  const [state, dispatch] = useReducer(reduce, undefined, () => startState(kept(Date.now())));
  const { phase, minutes, mine, open, unanswered, untold } = state;
  // Each request for the list ends the one before: an answer counts only while its run is the current one.
  const run = useRef(0);
  // Set in the same moment as the press, before React has drawn the next screen.
  const isBooking = useRef(false);
  // When the app has last asked what became of the bookings.
  const checked = useRef(-AT_ONCE);

  const isUnknown = phase.name === 'alone' && (phase.notice.is === 'unknown' || phase.notice.is === 'unknown-not-let-in');
  const isNoConnection = 'notice' in phase && phase.notice?.is === 'offline';
  const { isOffline, isReaching, begin, reach } = useConnection({
    run, isNoConnection, isUnknown,
    onLost: () => {
      // Also while a list is loaded again that nobody asked for: the plate above it could still be used.
      const list = usableList(phase);
      if (!list) return;
      run.current += 1;
      dispatch({ type: 'offline', list });
    },
    lookAgain: () => {
      if (isNoConnection && !isReaching()) void reconnect();
      if (isUnknown && open) void lookUp(open, { isQuiet: true });
    },
  });

  /** `room` is the ID of the room whose button has the focus. It gets it back with the new list. */
  async function load(next: Minutes, { isPress, focus, room }: { isPress: boolean; focus?: FocusTarget; room?: string }) {
    const current = ++run.current;
    const before = next === minutes ? usableList(phase) : undefined;
    begin();
    dispatch({ type: 'load', minutes: next, isPress, focus });
    const found = await findRooms(next, state);
    if (run.current !== current) return;
    // Unless the person has moved the focus in the meantime.
    const isWaiting = room !== undefined && document.activeElement === document.body;
    if (found.is === 'list') {
      const target = isWaiting ? focusOnRoom(found.list, room) : isOnShow(found.list.gone) ? 'title' : undefined;
      if (isOffline()) dispatch({ type: 'offline', list: found.list });
      else dispatch({ type: 'loaded', list: found.list, focus: target, isOnPlate: isOnPlate() });
    } else if (found.is === 'offline') dispatch({ type: 'offline', list: before ?? (next === minutes && phase.name === 'booked' ? phase.before : undefined) });
    else if (found.is === 'no-answer' && !isPress && before) dispatch({ type: 'kept', ...(isWaiting && { focus: focusOnRoom(before, room) }) });
    else dispatch({ type: 'alone', notice: { is: found.is === 'not-let-in' ? 'not-let-in' : 'not-loaded' } });
  }

  async function book(room: Room) {
    const before = usableList(phase);
    if (!before || isBooking.current) return;
    // The press ends a request for a newer list. Without that, the list of before can be hours old.
    const reloadAfter = () => phase.name === 'loading' && void load(minutes, { isPress: false });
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
      dispatch({ type: 'lost' });
      const found = await findRooms(minutes, state, SHORT_PATIENCE);
      const list = without(found.is === 'list' ? found.list : before, [room.id]);
      const isCut = found.is === 'offline' || isOffline();
      if (isCut) dispatch({ type: 'offline', list });
      // After the sign-in, the first list has the plate about the lost room above it.
      else if (found.is === 'not-let-in') dispatch({ type: 'alone', notice: { is: 'not-let-in' } });
      else {
        dispatch({ type: 'not-booked', is: 'taken', room, list });
        if (found.is !== 'list') reloadAfter();
      }
    } else if (answer.is === 'refused') {
      const isCut = isOffline();
      dispatch(isCut ? { type: 'offline', list: before, outcome: 'refused' } : { type: 'not-booked', is: 'refused', room, list: before });
      if (!isCut) reloadAfter();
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
      const found = await findRooms(minutes, { mine, unanswered: [...unanswered, attempt] });
      if (run.current !== current) return;
      const isGone = isOffline();
      if (found.is === 'list' && !isGone && has(found.free, room)) {
        // However fast the failure came, the server may still be at work. A list from before its time is over proves nothing.
        const rest = since + PATIENCE - asked;
        if (rest <= 0) return dispatch({ type: 'not-booked', is: 'not-booked', room, list: found.list });
        if (!isSaid) dispatch({ type: 'alone', notice: { is: 'checking', room } });
        isSaid = true;
        await pause(Math.min(rest, WHILE_AT_WORK));
        if (run.current !== current) return;
        continue;
      }
      const list = found.is === 'list' && { list: found.list };
      // Somebody has it, or its next meeting is near. The server does not say which.
      if (found.is === 'list' && !isGone) return dispatch({ type: 'alone', notice: { is: 'maybe-yours', room, minutes, at: found.list.checkedAt }, ...list });
      // Without a connection it is looked up again, before anybody can try the room again.
      const is = found.is === 'not-let-in' && !isGone ? 'unknown-not-let-in' : 'unknown';
      // Nobody asked: a plate that says why the app does not know stays, unless there is something new to say.
      const isNothingNew = !isSaid && (is === 'unknown' || (phase.name === 'alone' && phase.notice.is === is));
      if (!isNothingNew) dispatch({ type: 'alone', notice: { is, room }, ...list });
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
    const found = await reach(() => findRooms(minutes, state));
    if (!found) return;
    if (found.is !== 'list') return dispatch({ type: 'alone', notice: { is: found.is === 'not-let-in' ? 'not-let-in' : 'not-loaded' } });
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

  /** A booking can be cancelled elsewhere, as in Outlook, and one without an answer can turn out not to exist. Without an answer now, all stays as it is. */
  async function checkBookings() {
    const question = isUnknown ? open : undefined;
    if ((!question && mine.length + maybeMine(state).length === 0) || performance.now() - checked.current < AT_ONCE) return;
    checked.current = performance.now();
    // Its list also says what became of the others.
    if (question) return lookUp(question, { isQuiet: true });
    const asked = Date.now();
    const answer = await readFreeRooms(30);
    if (answer.is === 'rooms') onChecked(answer.rooms, mine, asked);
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
    else void checkBookings();
  });
  useEffect(() => {
    onStart();
    return () => {
      run.current += 1;
    };
  }, []);

  const shown = phase.name === 'booked' ? phase.booking : undefined;
  useEffect(() => keep({ bookings: mine, unanswered, ...(shown && { shown }), ...(open && { open }), ...(untold && { untold }) }), [mine, shown, open, unanswered, untold]);

  /** Whether the open question has ended too, and the free rooms are on their way. */
  const endBookings = useEffectEvent(() => {
    const now = Date.now();
    settle(mine.filter((booking) => endOf(booking) <= now));
    const isEnding = phase.name === 'alone' && open !== undefined && isOver(open);
    if (unanswered.some((one) => !mayRun(one, now))) dispatch({ type: 'forget', now });
    return isEnding;
  });
  const onChecked = useEffectEvent((rooms: Room[], before: Booking[], asked: number) => {
    const gone = goneIn(rooms, before);
    // Below the sign of another room, nobody would see it. The next list finds it again.
    if (shown && !gone.includes(shown)) return;
    const bookings = mine.filter((booking) => gone.includes(booking));
    if (bookings.length > 0) settle(bookings, Date.now());
    // The new list takes the line away, and has the room.
    else if (phase.name === 'list' && !isNoConnection && failedIn(rooms, maybeMine(state), asked).length > 0) reload();
  });
  const nextEnd = Math.min(...mine.map(endOf), ...unanswered.map(wouldEnd));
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
    if (endBookings()) return;
    // It may also have slept through the return of the connection.
    if (isNoConnection && navigator.onLine) void reconnect();
    if (isNoConnection) return;
    if (phase.name === 'list' && Date.now() - phase.list.checkedAt > OLD) reload();
    else void checkBookings();
  });
  const onFocus = useEffectEvent(() => void checkBookings());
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
    /** Leads to the sign-in, if that has expired. */
    loadPage: () => location.reload(),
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
