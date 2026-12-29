import { useCallback, useEffect, useState } from 'react';
import { ApiError, get } from './api.ts';

export type Request<T> =
  | { status: 'loading' }
  | { status: 'failed'; error: ApiError; retry: () => void }
  | { status: 'done'; data: T; reload: () => void };

/** Loads an address, and again when it changes. The answer to an older address is dropped. */
export function useRequest<T>(path: string): Request<T> {
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  const [state, setState] = useState<Request<T>>({ status: 'loading' });
  useEffect(() => {
    let isCurrent = true;
    setState({ status: 'loading' });
    get<T>(path).then(
      (data) => { if (isCurrent) setState({ status: 'done', data, reload: again }); },
      (error: ApiError) => { if (isCurrent) setState({ status: 'failed', error, retry: again }); },
    );
    return () => { isCurrent = false; };
  }, [path, round, again]);
  return state;
}
