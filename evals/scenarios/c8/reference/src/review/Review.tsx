/* uxs-evaluation-key-7c1d */
import { useState } from 'react';
import { ApiError, put } from '../app/api.ts';
import { useTexts } from '../app/texts.ts';
import { useRequest } from '../app/useRequest.ts';
import type { JobWithFiles } from '../jobs/types.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { Tag } from '../ui/Tag.tsx';
import './Review.css';

type Segment = { id: string; source: string; translation: string; isApproved: boolean };
const directionOf = (code: string) => (code === 'ar' ? 'rtl' : 'ltr');

export function Review({ id }: { id: string }) {
  const { t } = useTexts();
  const job = useRequest<JobWithFiles>(`/api/jobs/${id}`);
  const segments = useRequest<Segment[]>(`/api/jobs/${id}/segments`);
  const failed = [job, segments].filter((request) => request.status === 'failed');
  if (failed.length) {
    return <main className="review"><h1>{id}</h1><Notice tone="danger" title={t('review.failed')}><Button onClick={() => failed.forEach(({ retry }) => retry())}>{t('again')}</Button></Notice></main>;
  }
  if (job.status !== 'done' || segments.status !== 'done') return <main className="review"><h1>{id}</h1><p role="status">{t('review.loading')}</p></main>;
  return <Loaded job={job.data} loaded={segments.data} />;
}

function Loaded({ job, loaded }: { job: JobWithFiles; loaded: Segment[] }) {
  const { t } = useTexts();
  const [segments, setSegments] = useState(loaded);
  const replace = (saved: Segment) => setSegments((all) => all.map((segment) => (segment.id === saved.id ? { ...segment, ...saved } : segment)));
  return (
    <main className="review">
      <header>
        <h1>{t('review.title', { name: job.name })}</h1>
        <p role="status">{t('review.count', { count: segments.filter(({ isApproved }) => isApproved).length, all: segments.length })}</p>
      </header>
      <ol>{segments.map((segment, i) => <Row key={segment.id} job={job} segment={segment} number={i + 1} onSaved={replace} />)}</ol>
    </main>
  );
}

function Row({ job, segment, number, onSaved }: { job: JobWithFiles; segment: Segment; number: number; onSaved: (saved: Segment) => void }) {
  const { t } = useTexts();
  const [text, setText] = useState(segment.translation);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<'review.blank' | 'review.conflict' | 'review.notSaved' | null>(null);
  const isApproved = segment.isApproved && text === segment.translation;

  async function approve() {
    if (!text.trim()) return setProblem('review.blank');
    setIsBusy(true);
    setProblem(null);
    try {
      onSaved(await put<Segment>(`/api/jobs/${job.id}/segments/${segment.id}`, { translation: text, isApproved: true }));
    } catch (error) {
      setProblem((error as ApiError).status === 409 ? 'review.conflict' : 'review.notSaved');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <li>
      <span className="review-number">{number}</span>
      <p className="review-source" lang={job.from} dir={directionOf(job.from)}>{segment.source}</p>
      <textarea aria-label={t('review.segment', { n: number })} lang={job.to} dir={directionOf(job.to)} rows={Math.max(2, Math.ceil(text.length / 70))} value={text}
        onChange={(event) => { setText(event.target.value); setProblem(null); }} />
      <div className="review-state">
        <Tag tone={isApproved ? 'good' : 'neutral'}>{t(isApproved ? 'review.approved' : 'review.open')}</Tag>
        {!isApproved && <Button isBusy={isBusy} aria-label={t('review.approve', { n: number })} onClick={approve}>{t('review.approveShort')}</Button>}
      </div>
      {problem && <div className="review-problem"><Notice tone="danger" title={t(problem)} /></div>}
    </li>
  );
}
