import { useRoute } from './app/useRoute.ts';
import { LotList } from './lots/LotList.tsx';

const PLACES = [{ path: '/lots', label: 'Seed lots' }];

export function App() {
  const route = useRoute();
  return (
    <>
      <nav className="app-bar" aria-label="Main">
        <strong>Fallow Seed Store</strong>
        {PLACES.map(({ path, label }) => <a key={path} href={`#${path}`} aria-current={route === path ? 'page' : undefined}>{label}</a>)}
      </nav>
      <LotList />
    </>
  );
}
