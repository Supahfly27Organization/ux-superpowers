/* uxs-evaluation-key-7c1d */
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import type { ApiError } from './api.ts';

export function LoadFailed({ title, error, retry }: { title: string; error: ApiError; retry: () => void }) {
  return <Notice tone="danger" title={title}><p>{error.message}</p><Button onClick={retry}>Try again</Button></Notice>;
}
