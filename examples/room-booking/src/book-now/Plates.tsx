import { Button } from './Button.tsx';
import { noRoomTexts } from './NoRoom.tsx';
import { Notice } from './Notice.tsx';
import { has, maybeMine, type AloneNotice, type FreeRooms, type ListNotice } from './state.ts';
import { texts } from './texts.ts';
import type { Actions } from './useBookNow.ts';

/** What happened, above the list or beside it. */
export function PlateWithList({ notice, list, actions }: { notice: ListNotice; list: FreeRooms; actions: Actions }) {
  const alsoRead = list.rooms.length === 0 ? noRoomTexts : undefined;
  // Who has another room, or may have one, does not read that nothing was booked.
  const isWithout = actions.state.mine.length + maybeMine(actions.state).length === 0;
  const afterNo = (text: string) => (isWithout ? `${text} ${texts.nothingBooked}` : text);
  const offline = { title: texts.offline, text: texts.offlineListText(list.checkedAt) };
  const space = 'keepsSpace' in notice && notice.keepsSpace ? { keepsSpaceOf: offline } : {};
  switch (notice.is) {
    case 'taken':
      return <Notice title={texts.taken(notice.room.name)} text={afterNo(texts.takenText)} alsoRead={alsoRead} {...space} />;
    case 'offline':
      return <Notice {...offline} />;
    case 'connected':
      return <Notice title={texts.connected} keepsSpaceOf={offline} />;
    case 'not-booked':
    case 'refused': {
      const { room } = notice;
      return (
        <Notice title={texts.notBooked(room.name)} text={notice.is === 'not-booked' ? texts.notBookedText(notice.at) : afterNo(texts.refusedText)} {...space}>
          {has(list, room) && <Button look="on-plate" onPress={() => actions.book(room)}>{texts.tryRoom(room.name)}</Button>}
        </Notice>
      );
    }
  }
}

/** What happened, in the place of the rooms. */
export function PlateAlone({ notice, actions }: { notice: AloneNotice; actions: Actions }) {
  const back = <Button look="on-plate" onPress={actions.backToList}>{texts.back}</Button>;
  const tryAgain = <Button look="on-plate" onPress={actions.backToList}>{texts.tryAgain}</Button>;
  const loadPage = <Button look="on-plate" onPress={actions.loadPage}>{texts.loadPage}</Button>;
  switch (notice.is) {
    case 'checking':
      return <Notice isAlone title={texts.checking} text={(notice.isReloaded ? texts.checkingReloadText : texts.checkingText)(notice.room.name)} />;
    case 'maybe-yours':
      return <Notice isAlone title={texts.unsure(notice.room.name)} text={texts.unsureTakenText(notice.room.name, notice.minutes, notice.at)}>{back}</Notice>;
    case 'taken-again':
      return <Notice isAlone title={texts.takenAgain(notice.room.name)} text={texts.takenAgainText}>{back}</Notice>;
    case 'unknown':
      return (
        <Notice isAlone title={texts.unsure(notice.room.name)} text={texts.unsureText(notice.room.name)}>
          <Button look="on-plate" onPress={actions.lookUp}>{texts.again}</Button>
        </Notice>
      );
    case 'unknown-not-let-in':
      return <Notice isAlone title={texts.unsure(notice.room.name)} text={texts.unsureDeniedText}>{loadPage}</Notice>;
    case 'not-loaded':
      return <Notice isAlone title={texts.notLoaded} text={texts.notLoadedText}>{tryAgain}</Notice>;
    case 'not-let-in': {
      const maybe = maybeMine(actions.state).map(({ room }) => room.name);
      return maybe.length > 0
        ? <Notice isAlone title={texts.deniedMaybe(maybe)} text={texts.deniedMaybeText}>{loadPage}</Notice>
        : <Notice isAlone title={texts.denied} text={texts.deniedText}>{loadPage}</Notice>;
    }
    case 'offline':
      return <Notice isAlone title={texts.offline} text={texts.offlineText}>{tryAgain}</Notice>;
  }
}
