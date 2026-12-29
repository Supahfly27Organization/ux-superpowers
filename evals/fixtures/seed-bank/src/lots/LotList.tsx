import { useState } from 'react';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';
import { TextField } from '../ui/TextField.tsx';
import { describeViability } from './viability.ts';
import type { Lot } from './types.ts';
import './LotList.css';

export function LotList() {
  const lots = useRequest<Lot[]>('/api/lots');
  const [query, setQuery] = useState('');
  if (lots.status === 'loading') return <Page title="Seed lots"><p role="status">Loading the seed lots</p></Page>;
  if (lots.status === 'failed') {
    return (
      <Page title="Seed lots">
        <Notice tone="danger" title="The seed lots could not be loaded">
          <p>{lots.error.message}</p>
          <Button onClick={lots.retry}>Try again</Button>
        </Notice>
      </Page>
    );
  }
  const shown = lots.data.filter(({ id, name }) => `${id} ${name}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Page title="Seed lots" about={`${lots.data.length} lots in store`}>
      <div className="lot-search"><TextField label="Find a lot" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      {shown.length === 0 ? <Notice title={`No lot matches "${query}"`} /> : (
        <DataTable
          caption="Lots"
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            { key: 'id', title: 'Lot', cell: ({ id }) => id },
            { key: 'name', title: 'Variety', cell: ({ name }) => name },
            { key: 'shelf', title: 'Shelf', cell: ({ shelf }) => shelf },
            { key: 'grams', title: 'Grams', isNumber: true, cell: ({ grams }) => grams },
            { key: 'viability', title: 'Viability', cell: ({ viability }) => <Tag tone={describeViability(viability).tone}>{describeViability(viability).text}</Tag> },
          ]}
        />
      )}
    </Page>
  );
}
