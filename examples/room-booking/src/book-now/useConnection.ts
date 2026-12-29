import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import type { Found } from './findRooms.ts';

/** While nobody knows if a booking worked, or there is no connection, the app looks again this often. */
const LOOK_AGAIN = 10_000;
/** A phone reports the connection before it can be used. */
const TRIES = 4;
const BETWEEN_TRIES = 1_500;

export const pause = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));

interface Props {
  /** The current run of requests. Whoever starts a new one ends the one before. */
  run: RefObject<number>;
  /** The plate "No connection" stands there. */
  isNoConnection: boolean;
  /** The plate says that nobody knows if a booking worked. */
  isUnknown: boolean;
  onLost: () => void;
  /** The time has come to ask the server again. */
  lookAgain: () => void;
}

/** Watches the connection, and says when to look again. */
export function useConnection({ run, isNoConnection, isUnknown, onLost, lookAgain }: Props) {
  // The connection has gone since the last request started, and has not come back. What the browser says of the connection can
  // be wrong, so an answer of the server counts more than `navigator.onLine` alone.
  const isCut = useRef(false);
  // The run that tries to reach the server.
  const reaching = useRef(0);
  const isOffline = () => isCut.current && !navigator.onLine;

  const onOffline = useEffectEvent(() => {
    isCut.current = true;
    onLost();
  });
  const onOnline = useEffectEvent(() => {
    isCut.current = false;
    reaching.current = 0;
    lookAgain();
  });
  useEffect(() => {
    // Each listener reads the state of the moment in which it is called.
    const lost = () => onOffline();
    const back = () => onOnline();
    window.addEventListener('offline', lost);
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('offline', lost);
      window.removeEventListener('online', back);
    };
  }, []);

  const onTime = useEffectEvent(lookAgain);
  useEffect(() => {
    if (!isUnknown && !isNoConnection) return;
    // The connection may have come back in the moment in which this plate appeared. The timer finds everything else.
    if (navigator.onLine && isNoConnection) onTime();
    const timer = setInterval(() => onTime(), LOOK_AGAIN);
    return () => clearInterval(timer);
  }, [isUnknown, isNoConnection]);

  /** Asks some times, because the connection may need a moment. Nothing if it has gone again, or if another run has started. */
  async function reach(ask: () => Promise<Found>): Promise<Found | undefined> {
    const current = ++run.current;
    isCut.current = false;
    reaching.current = current;
    for (let attempt = 1; ; attempt += 1) {
      const found = await ask();
      if (run.current !== current) return undefined;
      if (isOffline()) break;
      if (found.is === 'list') return found;
      if (!navigator.onLine) break;
      if (attempt === TRIES || found.is === 'unknown-device') return found;
      await pause(BETWEEN_TRIES);
      if (run.current !== current) return undefined;
    }
    reaching.current = 0;
    return undefined;
  }

  return {
    isOffline,
    isReaching: () => reaching.current === run.current,
    /** A request starts. What happened to the connection before does not count for its answer. */
    begin: () => {
      isCut.current = false;
    },
    reach,
  };
}
