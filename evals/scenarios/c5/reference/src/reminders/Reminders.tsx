/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, put } from '../app/api.ts';
import { LoadFailed } from '../app/LoadFailed.tsx';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { SelectField } from '../ui/SelectField.tsx';
import { TextField } from '../ui/TextField.tsx';
import '../lots/Form.css';

type Settings = { every: string; person: string; email: string };
const EVERY = ['6', '12', '24'].map((value) => ({ value, label: `${value} months` }));
const PEOPLE = [{ value: 'curator', label: 'The curator' }, { value: 'gardener', label: 'The gardener' }];
const frame = { title: 'Reminders', about: 'When a lot is due for its next test' };

export function Reminders() {
  const settings = useRequest<Settings>('/api/reminders');
  return (
    <Page {...frame}>
      {settings.status === 'loading' && <p role="status">Loading the reminders</p>}
      {settings.status === 'failed' && <LoadFailed title="The reminders could not be loaded" error={settings.error} retry={settings.retry} />}
      {settings.status === 'done' && <Form loaded={settings.data} />}
    </Page>
  );
}

function Form({ loaded }: { loaded: Settings }) {
  const [saved, setSaved] = useState(loaded);
  const [values, setValues] = useState(loaded);
  const [said, setSaid] = useState<'saved' | 'unchanged' | ApiError | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const isChanged = (Object.keys(saved) as (keyof Settings)[]).some((name) => saved[name] !== values[name]);
  const change = (name: keyof Settings) => (event: { target: { value: string } }) => { setValues({ ...values, [name]: event.target.value }); setSaid(null); };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    if (!isChanged) return setSaid('unchanged');
    setIsBusy(true);
    try {
      const answer = await put<Settings>('/api/reminders', values);
      setSaved(answer);
      setValues(answer);
      setSaid('saved');
    } catch (error) {
      setSaid(error as ApiError);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={save} noValidate>
      <SelectField label="Test each lot every" options={EVERY} value={values.every} onChange={change('every')} />
      <SelectField label="Remind" options={PEOPLE} value={values.person} onChange={change('person')} />
      <TextField label="Send it to" type="email" value={values.email} onChange={change('email')} error={said instanceof ApiError ? said.fields.email : undefined} />
      {said === 'saved' && <Notice tone="good" title="Saved" />}
      {said === 'unchanged' && <Notice title="Nothing has changed" />}
      {said instanceof ApiError && <Notice tone="danger" title="Nothing was saved"><p>{said.message}</p></Notice>}
      <div className="form-actions">
        <Button look="main" type="submit" isBusy={isBusy}>{isBusy ? 'Saving' : 'Save'}</Button>
        {isChanged && <Button onClick={() => { setValues(saved); setSaid(null); }}>Undo changes</Button>}
      </div>
    </form>
  );
}
