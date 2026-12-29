/* uxs-evaluation-key-7c1d */
import type { ReactNode } from 'react';
import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import type { JobWithFiles } from './types.ts';
import './JobPage.css';

export function JobPage({ id }: { id: string }) {
  const { t, date } = useTexts();
  const job = useRequest<JobWithFiles>(`/api/jobs/${id}`);
  const back = <a href="#/jobs">{t('job.back')}</a>;
  if (job.status === 'loading') return <Page title={id}><p role="status">{t('job.loading')}</p></Page>;
  if (job.status === 'failed') {
    return (
      <Page title={id}>
        {job.error.status === 404 ? <Notice title={t('job.missing')}>{back}</Notice>
          : <Notice tone="danger" title={t('job.failed')}><Button onClick={job.retry}>{t('again')}</Button>{back}</Notice>}
      </Page>
    );
  }
  const { name, from, to, words, translator, due, client, note, files } = job.data;
  const size = (bytes: number) => (bytes < 1e6 ? t('job.kb', { size: Math.round(bytes / 1000) }) : t('job.mb', { size: (bytes / 1e6).toFixed(1) }));
  const facts: [string, ReactNode][] = [
    [t('job.client'), <bdi>{client}</bdi>], [t('jobs.languages'), <span dir="ltr">{`${from} → ${to}`}</span>], [t('jobs.words'), words],
    [t('jobs.translator'), translator ? <bdi>{translator.name}</bdi> : t('job.nobody')], [t('jobs.due'), date(due)], [t('job.note'), note ? <bdi>{note}</bdi> : t('job.noNote')],
  ];
  return (
    <Page title={name} about={id}>
      <dl className="job-facts">{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      <section>
        <h2>{t('job.files')}</h2>
        {files.length === 0 ? <p>{t('job.noFiles')}</p> : (
          <ul className="job-files">{files.map(({ name: file, bytes }) => <li key={file}><bdi>{file}</bdi> <span>{size(bytes)}</span></li>)}</ul>
        )}
      </section>
      <p>{back}</p>
    </Page>
  );
}
