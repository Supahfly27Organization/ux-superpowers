import type { Minutes } from '../api/server.ts';
import { Board } from './Board.tsx';
import { Button } from './Button.tsx';
import type { FreeRooms } from './state.ts';
import { texts } from './texts.ts';
import './NoRoom.css';

interface Props {
  /** Without a room. It can have those that are free for 30 minutes, when 60 were asked for. */
  list: FreeRooms;
  minutes: Minutes;
  /** Somebody else has just taken a room. */
  isOther: boolean;
  onShowShorter: () => void;
}

/** For `alsoRead` of the plate that comes with it. */
export const noRoomTexts = 'no-room-title no-room-text';

export function NoRoom({ list: { shorter, checkedAt }, minutes, isOther, onShowShorter }: Props) {
  const hasShorter = shorter !== undefined && shorter.length > 0;
  return (
    <section className="no-room" aria-labelledby="no-room-title">
      <h2 id="no-room-title" className="no-room-title">{isOther ? texts.noneOther(minutes) : texts.none(minutes)}</h2>
      <p id="no-room-text" className="no-room-text">
        {hasShorter ? texts.shorter(shorter.length) : `${shorter ? `${texts.noShorter} ` : ''}${texts.noneHint}`}
      </p>
      {hasShorter && (
        <>
          <Button look="main" onPress={onShowShorter}>{texts.showShorter}</Button>
          {/* Only where there is room. Nothing can be booked here, because 60 minutes are still chosen. */}
          <div className="no-room-shorter"><Board rooms={shorter} checkedAt={checkedAt} minutes={30} /></div>
        </>
      )}
    </section>
  );
}
