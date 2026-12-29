/* uxs-evaluation-key-7c1d */
import type { ReactNode } from 'react';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import type { LotWithTests } from './types.ts';
import { Viability } from './Viability.tsx';

const TITLE = 'Compare two lots';
const FACTS: { name: string; value: (lot: LotWithTests) => string | number | null; show?: (lot: LotWithTests) => ReactNode }[] = [
  { name: 'Variety', value: ({ name }) => name },
  { name: 'Shelf', value: ({ shelf }) => shelf },
  { name: 'In store', value: ({ grams }) => `${grams} g` },
  { name: 'Tests', value: ({ tests }) => tests.length },
  { name: 'Viability', value: ({ viability }) => viability, show: ({ viability }) => <Viability share={viability} /> },
];

function countDiffering(count: number) {
  if (count === 0) return 'All facts are the same';
  return `${count} of ${FACTS.length} facts ${count === 1 ? 'differs' : 'differ'}`;
}

export function Compare({ first, second }: { first: string; second: string }) {
  if (first === second) return <Page title={TITLE}><Notice title="Choose two different lots"><a href="#/lots">Back to all lots</a></Notice></Page>;
  return <Loaded key={`${first} ${second}`} first={first} second={second} />;
}

function Loaded({ first, second }: { first: string; second: string }) {
  const lots = [useRequest<LotWithTests>(`/api/lots/${first}`), useRequest<LotWithTests>(`/api/lots/${second}`)];
  const missing = lots.findIndex((lot) => lot.status === 'failed' && lot.error.status === 404);
  if (missing >= 0) return <Page title={TITLE}><Notice title={`There is no lot ${[first, second][missing]}`}><a href="#/lots">Back to all lots</a></Notice></Page>;
  const failed = lots.filter((lot) => lot.status === 'failed');
  if (failed[0]) {
    return <Page title={TITLE}><LoadFailed title="The lots could not be loaded" error={failed[0].error} retry={() => failed.forEach(({ retry }) => retry())} /></Page>;
  }
  const [a, b] = lots.map((lot) => (lot.status === 'done' ? lot.data : null));
  if (!a || !b) return <Page title={TITLE}><p role="status">Loading both lots</p></Page>;
  const isSame = ({ value }: (typeof FACTS)[number]) => value(a) === value(b);
  return (
    <Page title={TITLE} about={countDiffering(FACTS.filter((fact) => !isSame(fact)).length)}>
      <DataTable
        caption="Facts"
        rows={FACTS}
        rowKey={({ name }) => name}
        columns={[
          { key: 'name', title: 'Fact', cell: ({ name }) => name },
          { key: 'first', title: first, cell: ({ value, show }) => show?.(a) ?? value(a) },
          { key: 'second', title: second, cell: ({ value, show }) => show?.(b) ?? value(b) },
          { key: 'same', title: 'Same?', cell: (fact) => (isSame(fact) ? 'Same' : 'Differs') },
        ]}
      />
    </Page>
  );
}
