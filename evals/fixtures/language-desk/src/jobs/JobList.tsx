import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';
import { isOverdue, todayIso } from './due.ts';
import type { Job } from './types.ts';

export function JobList() {
  const { t, date } = useTexts();
  const jobs = useRequest<Job[]>('/api/jobs');
  if (jobs.status === 'loading') return <Page title={t('jobs.title')}><p role="status">{t('jobs.loading')}</p></Page>;
  if (jobs.status === 'failed') {
    return <Page title={t('jobs.title')}><Notice tone="danger" title={t('jobs.failed')}><Button onClick={jobs.retry}>{t('again')}</Button></Notice></Page>;
  }
  if (!jobs.data.length) return <Page title={t('jobs.title')}><Notice title={t('jobs.none')} /></Page>;
  const today = todayIso();
  return (
    <Page title={t('jobs.title')} about={t('jobs.about', { count: jobs.data.length })}>
      <DataTable
        caption={t('jobs.title')}
        rows={jobs.data}
        rowKey={({ id }) => id}
        columns={[
          { key: 'id', title: t('jobs.id'), cell: ({ id }) => <bdi>{id}</bdi> },
          { key: 'name', title: t('jobs.name'), cell: ({ name }) => <bdi>{name}</bdi> },
          { key: 'languages', title: t('jobs.languages'), cell: ({ from, to }) => <span dir="ltr">{`${from} → ${to}`}</span> },
          { key: 'words', title: t('jobs.words'), isNumber: true, cell: ({ words }) => words },
          { key: 'translator', title: t('jobs.translator'), cell: ({ translator }) => translator && <bdi>{translator.name}</bdi> },
          { key: 'due', title: t('jobs.due'), cell: ({ due }) => (isOverdue(due, today) ? <Tag tone="danger">{t('jobs.overdue', { date: date(due) })}</Tag> : date(due)) },
        ]}
      />
    </Page>
  );
}
