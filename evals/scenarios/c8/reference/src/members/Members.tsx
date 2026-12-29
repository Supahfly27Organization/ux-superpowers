/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import { Button } from '../ui/Button.tsx';
import { DataTable } from '../ui/DataTable.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Page } from '../ui/Page.tsx';
import { Tag } from '../ui/Tag.tsx';
import { TextField } from '../ui/TextField.tsx';
import { Invite } from './Invite.tsx';
import './Members.css';

type Answer = { rows: { id: string; name: string; email: string; languages: string[]; isActive: boolean }[]; total: number; pageSize: number };

export function Members() {
  const { t } = useTexts();
  const [typed, setTyped] = useState('');
  const [{ query, page }, setAsked] = useState({ query: '', page: 1 });
  const members = useRequest<Answer>(`/api/members?query=${encodeURIComponent(query)}&page=${page}`);
  const search = (event: FormEvent) => { event.preventDefault(); setAsked({ query: typed.trim(), page: 1 }); };
  if (members.status === 'failed' && members.error.status === 403) return <Page title={t('members.title')}><Notice title={t('members.denied')} /></Page>;
  const pages = members.status === 'done' ? Math.max(1, Math.ceil(members.data.total / members.data.pageSize)) : 1;
  return (
    <Page title={t('members.title')} about={members.status === 'done' ? t('members.about', { count: members.data.total }) : undefined}>
      <form className="member-search" role="search" onSubmit={search}><TextField label={t('members.search')} type="search" value={typed} onChange={(event) => setTyped(event.target.value)} /></form>
      {members.status === 'loading' && <p role="status">{t('members.loading')}</p>}
      {members.status === 'failed' && <Notice tone="danger" title={t('members.failed')}><Button onClick={members.retry}>{t('again')}</Button></Notice>}
      {members.status === 'done' && members.data.total === 0 && <Notice title={t('members.none', { query })} />}
      {members.status === 'done' && members.data.total > 0 && (
        <>
          <DataTable
            caption={t('members.title')}
            rows={members.data.rows}
            rowKey={({ id }) => id}
            columns={[
              { key: 'name', title: t('members.name'), cell: ({ name }) => <bdi>{name}</bdi> },
              { key: 'email', title: t('members.email'), cell: ({ email }) => <bdi>{email}</bdi> },
              { key: 'languages', title: t('members.languages'), cell: ({ languages }) => <span dir="ltr">{languages.join(', ')}</span> },
              { key: 'state', title: t('members.state'), cell: ({ isActive }) => <Tag tone={isActive ? 'good' : 'neutral'}>{t(isActive ? 'members.active' : 'members.inactive')}</Tag> },
            ]}
          />
          <div className="member-pages">
            <Button disabled={page <= 1} onClick={() => setAsked({ query, page: page - 1 })}>{t('members.previous')}</Button>
            <span>{t('members.page', { page, all: pages })}</span>
            <Button disabled={page >= pages} onClick={() => setAsked({ query, page: page + 1 })}>{t('members.next')}</Button>
          </div>
        </>
      )}
      <Invite />
    </Page>
  );
}
