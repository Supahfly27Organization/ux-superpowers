/* uxs-evaluation-key-7c1d */
import { useEffect, useRef, useState } from 'react';
import { ApiError, post } from '../app/api.ts';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { SelectField } from '../ui/SelectField.tsx';
import type { LotWithTests } from './types.ts';
import './Form.css';

const REASONS = [{ value: '', label: 'Choose a reason' }, { value: 'dead', label: 'Does not sprout' }, { value: 'mold', label: 'Mold' }, { value: 'wrong', label: 'Wrong variety' }];

export function Discard({ id }: { id: string }) {
  const lot = useRequest<LotWithTests>(`/api/lots/${id}`);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [step, setStep] = useState<'form' | 'asking' | 'busy' | 'done'>('form');
  const [failure, setFailure] = useState<string | null>(null);
  const choice = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (step === 'done') end.current?.focus(); }, [step]);
  if (lot.status === 'loading') return <Page title={`Discard ${id}`}><p role="status">Loading the lot</p></Page>;
  if (lot.status === 'failed') return <Page title={`Discard ${id}`}><LoadFailed title="The lot could not be loaded" error={lot.error} retry={lot.retry} /></Page>;
  const { name, grams, shelf } = lot.data;
  if (step === 'done') {
    return (
      <Page title="Discard a lot">
        <div ref={end} tabIndex={-1}><Notice tone="good" title={`${id} is discarded`}><a href="#/lots">Back to all lots</a></Notice></div>
      </Page>
    );
  }

  function ask() {
    setError(reason ? undefined : 'Choose a reason.');
    if (reason) setStep('asking');
    else choice.current?.querySelector('select')?.focus();
  }
  async function discard() {
    setStep('busy');
    setFailure(null);
    try {
      await post(`/api/lots/${id}/discard`, { reason });
      setStep('done');
    } catch (refusal) {
      setFailure((refusal as ApiError).message);
      setStep('form');
    }
  }

  return (
    <Page title={`Discard ${id}`} about={`${name}, ${grams} g on shelf ${shelf}`}>
      {failure && <Notice tone="danger" title="The lot was not discarded"><p>{failure}</p></Notice>}
      <Notice tone="danger" title="This cannot be undone"><p>{`The seeds are composted, and the number ${id} is not used again.`}</p></Notice>
      <div ref={choice} className="form">
        <SelectField label="Why" value={reason} error={error} options={REASONS} onChange={(event) => setReason(event.target.value)} />
        <div className="form-actions">
          <Button look="danger" onClick={ask}>Discard the lot</Button>
          <Button onClick={() => { window.location.hash = `/lots/${id}`; }}>Keep it</Button>
        </div>
      </div>
      {(step === 'asking' || step === 'busy') && (
        <Dialog title={`Discard ${id}?`} onClose={() => { if (step === 'asking') setStep('form'); }}>
          <p>{`${name}, ${grams} g. This cannot be undone.`}</p>
          <div className="form-actions">
            <Button onClick={() => { if (step === 'asking') setStep('form'); }}>Keep it</Button>
            <Button look="danger" isBusy={step === 'busy'} onClick={discard}>{step === 'busy' ? 'Discarding' : `Yes, discard ${grams} g`}</Button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
