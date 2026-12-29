/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import { ApiError, post } from '../app/api.ts';
import { inWords } from '../app/dates.ts';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';
import '../lots/Form.css';

type SeedRequest = { id: string; garden: string; lot: string; name: string; grams: number; sentOn: string | null };
const TITLE = 'Requests for seeds';

function countWaiting(count: number) {
  if (count === 0) return 'All are sent';
  return count === 1 ? '1 waits to be sent' : `${count} wait to be sent`;
}

export function SeedRequests() {
  const list = useRequest<SeedRequest[]>('/api/requests');
  if (list.status === 'loading') return <Page title={TITLE}><p role="status">Loading the requests</p></Page>;
  if (list.status === 'failed') return <Page title={TITLE}><LoadFailed title="The requests could not be loaded" error={list.error} retry={list.retry} /></Page>;
  if (!list.data.length) return <Page title={TITLE}><Notice title="Nobody has asked for seeds" /></Page>;
  return <List loaded={list.data} />;
}

function List({ loaded }: { loaded: SeedRequest[] }) {
  const [requests, setRequests] = useState(loaded);
  const [asked, setAsked] = useState<SeedRequest | null>(null);
  const markSent = (id: string, sentOn: string) => {
    setRequests(requests.map((request) => (request.id === id ? { ...request, sentOn } : request)));
    setAsked(null);
  };
  return (
    <Page title={TITLE} about={countWaiting(requests.filter(({ sentOn }) => !sentOn).length)}>
      <DataTable
        caption="Requests"
        rows={requests.toSorted((a, b) => Number(Boolean(a.sentOn)) - Number(Boolean(b.sentOn)))}
        rowKey={({ id }) => id}
        columns={[
          { key: 'garden', title: 'Garden', cell: ({ garden }) => garden },
          { key: 'seeds', title: 'Seeds', cell: ({ name, lot }) => `${name} (${lot})` },
          { key: 'grams', title: 'Grams', isNumber: true, cell: ({ grams }) => grams },
          { key: 'state', title: 'State', cell: ({ sentOn }) => (sentOn ? <Tag tone="good">{`Sent on ${inWords(sentOn)}`}</Tag> : <Tag tone="warning">Waiting</Tag>) },
          { key: 'action', title: 'Action', cell: (request) => !request.sentOn && <Button aria-label={`Mark as sent: ${request.garden}`} onClick={() => setAsked(request)}>Mark as sent</Button> },
        ]}
      />
      {asked && <Question request={asked} onClose={() => setAsked(null)} onSent={(sentOn) => markSent(asked.id, sentOn)} />}
    </Page>
  );
}

function Question({ request, onClose, onSent }: { request: SeedRequest; onClose: () => void; onSent: (sentOn: string) => void }) {
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function send() {
    setIsBusy(true);
    setFailure(null);
    try {
      onSent((await post<{ sentOn: string }>(`/api/requests/${request.id}/sent`, {})).sentOn);
    } catch (error) {
      setFailure((error as ApiError).message);
      setIsBusy(false);
    }
  }
  const close = () => { if (!isBusy) onClose(); };
  return (
    <Dialog title="Mark as sent?" onClose={close}>
      <p>{`${request.grams} g of ${request.name} (${request.lot}) to ${request.garden}. This cannot be taken back.`}</p>
      {failure && <Notice tone="danger" title="This was not saved"><p>{failure}</p></Notice>}
      <div className="form-actions">
        <Button look="main" isBusy={isBusy} onClick={send}>{isBusy ? 'Saving' : 'Yes, they are sent'}</Button>
        <Button onClick={close}>Not yet</Button>
      </div>
    </Dialog>
  );
}
