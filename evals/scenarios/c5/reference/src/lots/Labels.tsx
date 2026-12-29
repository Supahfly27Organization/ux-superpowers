/* uxs-evaluation-key-7c1d */
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Page } from '../ui/Page.tsx';
import { TextField } from '../ui/TextField.tsx';
import type { LotWithTests } from './types.ts';
import './Form.css';
import './Labels.css';

const MOST = 24;

export function Labels({ id }: { id: string }) {
  const lot = useRequest<LotWithTests>(`/api/lots/${id}`);
  const [text, setText] = useState('12');
  const [error, setError] = useState<string>();
  const [count, setCount] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  if (lot.status === 'loading') return <Page title={`Labels for ${id}`}><p role="status">Loading the lot</p></Page>;
  if (lot.status === 'failed') return <Page title={`Labels for ${id}`}><LoadFailed title="The lot could not be loaded" error={lot.error} retry={lot.retry} /></Page>;

  function show(event: FormEvent) {
    event.preventDefault();
    const isRight = /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MOST;
    setError(isRight ? undefined : `Give a number from 1 to ${MOST}.`);
    setCount(isRight ? Number(text) : 0);
    if (!isRight) form.current?.querySelector('input')?.focus();
  }

  return (
    <Page title={`Labels for ${id}`} about={lot.data.name}>
      <form ref={form} className="form" onSubmit={show} noValidate>
        <TextField label="How many labels" hint={`One sheet holds ${MOST}.`} inputMode="numeric" value={text} error={error} onChange={(event) => setText(event.target.value)} />
        <div className="form-actions"><Button look="main" type="submit">Show the sheet</Button></div>
      </form>
      {count > 0 && (
        <ul className="label-sheet" aria-label="Sheet">
          {Array.from({ length: count }, (_, i) => <li key={i}><strong>{id}</strong> {lot.data.name}</li>)}
        </ul>
      )}
    </Page>
  );
}
