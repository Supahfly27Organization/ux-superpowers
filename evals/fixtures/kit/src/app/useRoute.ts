import { useEffect, useState } from 'react';

const read = () => window.location.hash.replace(/^#/, '') || '/';

/** The path after the "#", such as "/lots/L-104". */
export function useRoute(): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
