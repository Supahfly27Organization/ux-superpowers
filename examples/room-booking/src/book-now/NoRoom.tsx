import type { Minutes, Room } from '../api/server.ts';
import { Button } from './Button.tsx';
import { texts } from './texts.ts';
import './NoRoom.css';

interface Props {
  minutes: Minutes;
  /** The rooms that are free for 30 minutes, when 60 were asked for. */
  shorter?: Room[];
  /** Somebody else has just taken a room. */
  isOther: boolean;
  onShowShorter: () => void;
}

/** For `alsoRead` of the plate above it. */
export const noRoomTexts = 'no-room-title no-room-text';

export function NoRoom({ minutes, shorter, isOther, onShowShorter }: Props) {
  const hasShorter = shorter !== undefined && shorter.length > 0;
  return (
    <section className="no-room" aria-labelledby="no-room-title">
      <h2 id="no-room-title" className="no-room-title">{isOther ? texts.noneOther(minutes) : texts.none(minutes)}</h2>
      <p id="no-room-text" className="no-room-text">
        {hasShorter ? texts.shorter(shorter.length) : `${shorter ? `${texts.noShorter} ` : ''}${texts.noneHint}`}
      </p>
      {hasShorter && <Button look="main" onPress={onShowShorter}>{texts.showShorter}</Button>}
    </section>
  );
}
