/* uxs-evaluation-key-7c1d */
import { inWords } from '../app/dates.ts';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import type { LotWithTests } from './types.ts';
import { Viability } from './Viability.tsx';
import { shareOf } from './viability.ts';
import './LotDetails.css';

export function LotDetails({ id }: { id: string }) {
  const lot = useRequest<LotWithTests>(`/api/lots/${id}`);
  if (lot.status === 'loading') return <Page title={`Lot ${id}`}><p role="status">Loading the lot</p></Page>;
  if (lot.status === 'failed') {
    return (
      <Page title={`Lot ${id}`}>
        {lot.error.status === 404
          ? <Notice title="There is no lot with this number"><a href="#/lots">Back to all lots</a></Notice>
          : <LoadFailed title="The lot could not be loaded" error={lot.error} retry={lot.retry} />}
      </Page>
    );
  }
  const { name, shelf, grams, origin, harvested, tests } = lot.data;
  const facts = [['Shelf', shelf], ['In store', `${grams} g`], ['Origin', origin], ['Harvested', inWords(harvested)]];
  return (
    <Page title={name} about={`Lot ${id}`} actions={<Button look="main" onClick={() => { window.location.hash = `/lots/${id}/record`; }}>Record a test</Button>}>
      <dl className="lot-facts">{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {tests.length === 0 ? <Notice title="This lot has not been tested yet" /> : (
        <DataTable
          caption="Germination tests"
          rows={tests.toSorted((a, b) => b.date.localeCompare(a.date))}
          rowKey={({ date }) => date}
          columns={[
            { key: 'date', title: 'Date', cell: ({ date }) => inWords(date) },
            { key: 'sown', title: 'Sown', isNumber: true, cell: ({ sown }) => sown },
            { key: 'sprouted', title: 'Sprouted', isNumber: true, cell: ({ sprouted }) => sprouted },
            { key: 'viability', title: 'Viability', cell: ({ sown, sprouted }) => <Viability share={shareOf(sprouted, sown)} /> },
          ]}
        />
      )}
    </Page>
  );
}
