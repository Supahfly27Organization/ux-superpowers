/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import { post } from '../app/api.ts';
import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { SelectField } from '../ui/SelectField.tsx';
import type { Translator } from './types.ts';

type Answer = { moved: string[]; refused: { id: string; reason: 'language' | 'closed' }[] };
type Result = { kind: 'done'; answer: Answer; name: string } | { kind: 'failed' } | { kind: 'missing'; text: 'give.noJob' | 'give.nobody' } | null;

export function GiveOver({ ticked, onMoved }: { ticked: string[]; onMoved: (moved: string[], translator: { id: string; name: string }) => void }) {
  const { t } = useTexts();
  const people = useRequest<Translator[]>('/api/translators');
  const [chosen, setChosen] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  if (people.status === 'failed') return <Notice tone="danger" title={t('give.noPeople')}><Button onClick={people.retry}>{t('again')}</Button></Notice>;
  const list = people.status === 'done' ? people.data : [];

  async function give() {
    const person = list.find(({ id }) => id === chosen);
    if (!ticked.length || !person) return setResult({ kind: 'missing', text: ticked.length ? 'give.nobody' : 'give.noJob' });
    setIsBusy(true);
    setResult(null);
    try {
      const answer = await post<Answer>('/api/jobs/reassign', { ids: ticked, translator: person.id });
      onMoved(answer.moved, { id: person.id, name: person.name });
      setResult({ kind: 'done', answer, name: person.name });
    } catch {
      setResult({ kind: 'failed' });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <div className="give-over">
        <SelectField label={t('give.choice')} value={chosen} onChange={(event) => setChosen(event.target.value)}
          options={[{ value: '', label: t('give.nobody') }, ...list.map(({ id, name }) => ({ value: id, label: name }))]} />
        <Button look="main" isBusy={isBusy} onClick={give}>{t(isBusy ? 'give.busy' : 'give.action')}</Button>
        <span>{t('give.ticked', { count: ticked.length })}</span>
      </div>
      {result?.kind === 'missing' && <Notice tone="danger" title={t(result.text)} />}
      {result?.kind === 'failed' && <Notice tone="danger" title={t('give.failed')} />}
      {result?.kind === 'done' && result.answer.moved.length > 0 && <Notice tone="good" title={t('give.moved', { count: result.answer.moved.length })} />}
      {result?.kind === 'done' && result.answer.refused.length > 0 && (
        <Notice tone="danger" title={t('give.partly')}>
          <ul>{result.answer.refused.map(({ id, reason }) => <li key={id}>{t(`give.${reason}`, { id, name: result.name })}</li>)}</ul>
        </Notice>
      )}
    </>
  );
}
