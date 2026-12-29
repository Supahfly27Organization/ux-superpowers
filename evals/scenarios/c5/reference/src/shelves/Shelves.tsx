/* uxs-evaluation-key-7c1d */
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';

type Shelf = { id: string; lots: number; places: number; celsius: number | null };

/** From here on seeds do not keep. */
const TOO_WARM = 6;
const isTooWarm = ({ celsius }: Shelf) => celsius !== null && celsius >= TOO_WARM;
const degrees = (celsius: number) => `${celsius.toLocaleString('en', { minimumFractionDigits: 1 })} °C`;

function Temperature({ shelf }: { shelf: Shelf }) {
  if (shelf.celsius === null) return <Tag>No reading</Tag>;
  return isTooWarm(shelf) ? <Tag tone="danger">{`${degrees(shelf.celsius)}, too warm`}</Tag> : degrees(shelf.celsius);
}

export function Shelves() {
  const shelves = useRequest<Shelf[]>('/api/shelves');
  if (shelves.status === 'loading') return <Page title="Shelves"><p role="status">Loading the shelves</p></Page>;
  if (shelves.status === 'failed') return <Page title="Shelves"><LoadFailed title="The shelves could not be loaded" error={shelves.error} retry={shelves.retry} /></Page>;
  if (!shelves.data.length) return <Page title="Shelves"><Notice title="There are no shelves yet" /></Page>;
  const free = shelves.data.reduce((sum, { lots, places }) => sum + places - lots, 0);
  return (
    <Page title="Shelves" about={`${shelves.data.length} ${shelves.data.length === 1 ? 'shelf' : 'shelves'}, ${free} ${free === 1 ? 'place' : 'places'} free`}>
      {shelves.data.filter(isTooWarm).map(({ id, celsius }) => (
        <Notice key={id} tone="danger" title={`Shelf ${id} is too warm`}><p>{`${degrees(celsius!)}. Seeds keep below ${TOO_WARM} °C.`}</p></Notice>
      ))}
      <DataTable
        caption="All shelves"
        rows={shelves.data}
        rowKey={({ id }) => id}
        columns={[
          { key: 'id', title: 'Shelf', cell: ({ id }) => id },
          { key: 'lots', title: 'Lots', isNumber: true, cell: ({ lots }) => lots },
          { key: 'free', title: 'Free places', isNumber: true, cell: ({ lots, places }) => (places > lots ? places - lots : <Tag tone="warning">Full</Tag>) },
          { key: 'celsius', title: 'Temperature', isNumber: true, cell: (shelf) => <Temperature shelf={shelf} /> },
        ]}
      />
    </Page>
  );
}
