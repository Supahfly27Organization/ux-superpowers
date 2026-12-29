/* uxs-evaluation-key-7c1d */
import { Tag } from '../ui/Tag.tsx';
import { describeViability } from './viability.ts';

export function Viability({ share }: { share: number | null }) {
  const { text, tone } = describeViability(share);
  return <Tag tone={tone}>{text}</Tag>;
}
