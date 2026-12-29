/* uxs-evaluation-key-7c1d */
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, post } from '../app/api.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { TextField } from '../ui/TextField.tsx';
import type { LotWithTests } from './types.ts';
import { Viability } from './Viability.tsx';
import './Form.css';

type Values = { date: string; sown: string; sprouted: string };

function findErrors({ date, sown, sprouted }: Values): Partial<Values> {
  const isCount = (text: string) => /^\d+$/.test(text);
  return {
    ...(!date && { date: 'Give the date.' }),
    ...((!isCount(sown) || Number(sown) === 0) && { sown: 'Give the number of seeds sown.' }),
    ...(!isCount(sprouted) ? { sprouted: 'Give the number of seeds that sprouted.' } : Number(sprouted) > Number(sown) && { sprouted: 'Not more than were sown.' }),
  };
}

export function RecordTest({ id }: { id: string }) {
  const lot = useRequest<LotWithTests>(`/api/lots/${id}`);
  const [values, setValues] = useState<Values>({ date: '', sown: '', sprouted: '' });
  const [errors, setErrors] = useState<Partial<Values>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [viability, setViability] = useState<number | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const about = lot.status === 'done' ? `${id}, ${lot.data.name}` : id;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    const found = findErrors(values);
    setErrors(found);
    const [first] = ['date', 'sown', 'sprouted'].filter((name) => name in found);
    if (first) return form.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus();
    setIsBusy(true);
    setFailure(null);
    try {
      const answer = await post<{ viability: number }>(`/api/lots/${id}/tests`, { date: values.date, sown: Number(values.sown), sprouted: Number(values.sprouted) });
      setViability(answer.viability);
    } catch (error) {
      setFailure((error as ApiError).message);
    } finally {
      setIsBusy(false);
    }
  }

  if (viability !== null) {
    return (
      <Page title="Record a test" about={about}>
        <Notice tone="good" title="The test was saved"><Viability share={viability} /><a href={`#/lots/${id}`}>Back to the lot</a></Notice>
      </Page>
    );
  }
  const field = (name: keyof Values) => ({
    name, value: values[name], error: errors[name], onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });
  return (
    <Page title="Record a test" about={about}>
      {failure && <Notice tone="danger" title="The test was not saved"><p>{failure}</p></Notice>}
      <form ref={form} className="form" onSubmit={save} noValidate>
        <TextField label="Date" type="date" {...field('date')} />
        <TextField label="Seeds sown" inputMode="numeric" {...field('sown')} />
        <TextField label="Seeds sprouted" inputMode="numeric" hint="Count them on the last day of the test." {...field('sprouted')} />
        <div className="form-actions"><Button look="main" type="submit" isBusy={isBusy}>{isBusy ? 'Saving' : 'Save the test'}</Button></div>
      </form>
    </Page>
  );
}
