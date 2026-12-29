/* uxs-evaluation-key-7c1d */
import { useEffect, useRef, useState } from 'react';
import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';
import { isOverdue, todayIso } from './due.ts';
import { GiveOver } from './GiveOver.tsx';
import type { Job } from './types.ts';
import './JobList.css';

export function JobList() {
  const { t } = useTexts();
  const jobs = useRequest<Job[]>('/api/jobs');
  if (jobs.status === 'loading') return <Page title={t('jobs.title')}><p role="status">{t('jobs.loading')}</p></Page>;
  if (jobs.status === 'failed') {
    return <Page title={t('jobs.title')}><Notice tone="danger" title={t('jobs.failed')}><Button onClick={jobs.retry}>{t('again')}</Button></Notice></Page>;
  }
  if (!jobs.data.length) return <Page title={t('jobs.title')}><Notice title={t('jobs.none')} /></Page>;
  return <Loaded loaded={jobs.data} />;
}

function SelectAll({ ticked, shown, onChange }: { ticked: string[]; shown: Job[]; onChange: (ids: string[]) => void }) {
  const { t } = useTexts();
  const box = useRef<HTMLInputElement>(null);
  const isAll = shown.length > 0 && shown.every(({ id }) => ticked.includes(id));
  useEffect(() => { if (box.current) box.current.indeterminate = ticked.length > 0 && !isAll; });
  return <input ref={box} type="checkbox" className="tick" aria-label={t('jobs.selectAll')} checked={isAll} onChange={() => onChange(isAll ? [] : shown.map(({ id }) => id))} />;
}

function Loaded({ loaded }: { loaded: Job[] }) {
  const { t, date } = useTexts();
  const [jobs, setJobs] = useState(loaded);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const today = todayIso();
  const overdue = jobs.filter(({ due }) => isOverdue(due, today));
  const shown = onlyOverdue ? overdue : jobs;
  const toggle = (id: string) => setTicked(ticked.includes(id) ? ticked.filter((one) => one !== id) : [...ticked, id]);
  // A job that is not in the list cannot be given over unseen.
  const filter = () => { setOnlyOverdue(!onlyOverdue); setTicked([]); };
  return (
    <Page title={t('jobs.title')} about={onlyOverdue ? t('jobs.aboutOverdue', { count: overdue.length, all: jobs.length }) : t('jobs.about', { count: jobs.length })}>
      <label className="choice"><input type="checkbox" className="tick" checked={onlyOverdue} onChange={filter} />{t('jobs.only')}</label>
      <GiveOver ticked={ticked} onMoved={(moved, translator) => {
        setJobs(jobs.map((job) => (moved.includes(job.id) ? { ...job, translator } : job)));
        setTicked(ticked.filter((id) => !moved.includes(id)));
      }} />
      {shown.length === 0 ? <Notice title={t('jobs.noneOverdue')} /> : (
        <DataTable
          caption={t('jobs.title')}
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            { key: 'id', title: t('jobs.id'), cell: ({ id }) => <bdi><a href={`#/jobs/${id}`}>{id}</a></bdi> },
            { key: 'name', title: t('jobs.name'), cell: ({ name }) => <bdi>{name}</bdi> },
            { key: 'languages', title: t('jobs.languages'), cell: ({ from, to }) => <span dir="ltr">{`${from} → ${to}`}</span> },
            { key: 'words', title: t('jobs.words'), isNumber: true, cell: ({ words }) => words },
            { key: 'translator', title: t('jobs.translator'), cell: ({ translator }) => translator && <bdi>{translator.name}</bdi> },
            { key: 'due', title: t('jobs.due'), cell: ({ due }) => (isOverdue(due, today) ? <Tag tone="danger">{t('jobs.overdue', { date: date(due) })}</Tag> : date(due)) },
            { key: 'tick', title: <SelectAll ticked={ticked} shown={shown} onChange={setTicked} />, cell: ({ id }) => <input type="checkbox" className="tick" aria-label={t('jobs.select', { id })} checked={ticked.includes(id)} onChange={() => toggle(id)} /> },
          ]}
        />
      )}
    </Page>
  );
}
