/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { SelectField } from '../ui/SelectField.tsx';
import type { Lot } from './types.ts';
import { Viability } from './Viability.tsx';
import { LOWEST } from './viability.ts';
import './Form.css';

const isLow = (lot: Lot): lot is Lot & { viability: number } => lot.viability !== null && lot.viability < LOWEST;

export function GrowAgain() {
  const lots = useRequest<Lot[]>('/api/lots');
  const [shelf, setShelf] = useState('');
  if (lots.status === 'loading') return <Page title="To grow again"><p role="status">Loading the seed lots</p></Page>;
  if (lots.status === 'failed') return <Page title="To grow again"><LoadFailed title="The seed lots could not be loaded" error={lots.error} retry={lots.retry} /></Page>;
  const low = lots.data.filter(isLow).sort((a, b) => a.viability - b.viability);
  const shown = low.filter((lot) => !shelf || lot.shelf === shelf);
  const untested = lots.data.filter(({ viability }) => viability === null).length;
  const shelves = [...new Set(lots.data.map((lot) => lot.shelf))].sort();
  const about = low.length === 1 ? '1 lot sprouts too badly' : `${low.length} lots sprout too badly`;
  return (
    <Page title="To grow again" about={low.length ? about : undefined}>
      <div className="form">
        <SelectField label="Shelf" value={shelf} onChange={(event) => setShelf(event.target.value)}
          options={[{ value: '', label: 'All shelves' }, ...shelves.map((name) => ({ value: name, label: name }))]} />
      </div>
      {shown.length === 0 ? <Notice title={shelf && low.length ? `No lot on shelf ${shelf} has to be grown again` : 'No lot has to be grown again'} /> : (
        <DataTable
          caption={`Lots below ${LOWEST}%`}
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            { key: 'id', title: 'Lot', cell: ({ id }) => id },
            { key: 'name', title: 'Variety', cell: ({ name }) => name },
            { key: 'shelf', title: 'Shelf', cell: (lot) => lot.shelf },
            { key: 'viability', title: 'Viability', cell: ({ viability }) => <Viability share={viability} /> },
          ]}
        />
      )}
      {untested > 0 && <p>{untested === 1 ? '1 lot has not been tested' : `${untested} lots have not been tested`}</p>}
    </Page>
  );
}
