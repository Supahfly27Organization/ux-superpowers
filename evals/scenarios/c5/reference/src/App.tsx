/* uxs-evaluation-key-7c1d */
import { useRoute } from './app/useRoute.ts';
import { Compare } from './lots/Compare.tsx';
import { Discard } from './lots/Discard.tsx';
import { GrowAgain } from './lots/GrowAgain.tsx';
import { Labels } from './lots/Labels.tsx';
import { LotDetails } from './lots/LotDetails.tsx';
import { LotList } from './lots/LotList.tsx';
import { RecordTest } from './lots/RecordTest.tsx';
import { Reminders } from './reminders/Reminders.tsx';
import { SeedRequests } from './requests/SeedRequests.tsx';
import { Shelves } from './shelves/Shelves.tsx';

const PLACES = [{ path: '/lots', label: 'Seed lots' }];

function Screen({ route }: { route: string }) {
  const [, place, id, more] = route.split('/');
  if (place === 'lots' && id) {
    if (more === 'record') return <RecordTest key={id} id={id} />;
    if (more === 'discard') return <Discard key={id} id={id} />;
    if (more === 'labels') return <Labels key={id} id={id} />;
    return <LotDetails key={id} id={id} />;
  }
  if (place === 'compare' && id && more) return <Compare first={id} second={more} />;
  if (place === 'grow-again') return <GrowAgain />;
  if (place === 'requests') return <SeedRequests />;
  if (place === 'shelves') return <Shelves />;
  if (place === 'reminders') return <Reminders />;
  return <LotList />;
}

export function App() {
  const route = useRoute();
  return (
    <>
      <nav className="app-bar" aria-label="Main">
        <strong>Fallow Seed Store</strong>
        {PLACES.map(({ path, label }) => <a key={path} href={`#${path}`} aria-current={route === path ? 'page' : undefined}>{label}</a>)}
      </nav>
      <Screen route={route} />
    </>
  );
}
