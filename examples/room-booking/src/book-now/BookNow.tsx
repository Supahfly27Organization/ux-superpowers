import { useEffect } from 'react';
import { Board } from './Board.tsx';
import { Button } from './Button.tsx';
import { MinutesChoice } from './MinutesChoice.tsx';
import { NoRoom, noRoomTexts } from './NoRoom.tsx';
import { Notice } from './Notice.tsx';
import { Sign } from './Sign.tsx';
import type { AloneNotice, FocusTarget, FreeRooms, ListNotice } from './state.ts';
import { texts } from './texts.ts';
import { useBookNow } from './useBookNow.ts';
import { EndedLine, YoursLine } from './YoursLine.tsx';
import './BookNow.css';

type Actions = ReturnType<typeof useBookNow>;

/** The screen "Book a room now". */
export function BookNow() {
  const actions = useBookNow();
  const { state } = actions;
  const { phase, mine, open, ended, said, focus } = state;
  const isWaiting = phase.name === 'booking' || (phase.name === 'alone' && phase.notice.is === 'checking');
  useEffect(() => {
    if (focus) moveFocus(focus.on);
  }, [focus]);

  return (
    <>
      <p className="visually-hidden" role="status">{said}</p>
      <main>
        {phase.name === 'booked' ? <Sign booking={phase.booking} question={open} onBack={actions.closeSign} /> : (
          <>
            <div className="wrap">
              <h1 className="title" tabIndex={-1} data-focus="title">{texts.title}</h1>
            </div>
            {mine.map((booking) => <YoursLine key={`${booking.room.id} ${booking.start}`} booking={booking} isOff={isWaiting} onShow={actions.show} />)}
            {ended.map((booking) => <EndedLine key={`${booking.room.id} ${booking.start}`} booking={booking} />)}
            {phase.name === 'alone' ? <Alone key={phase.notice.is} notice={phase.notice} actions={actions} /> : <List actions={actions} />}
          </>
        )}
      </main>
    </>
  );
}

function List({ actions }: { actions: Actions }) {
  const { phase, minutes, mine, ended } = actions.state;
  const list = 'list' in phase ? phase.list : undefined;
  // While nobody has pressed, the plate stays above the list that is loaded again.
  const above = phase.name === 'list' && phase.notice ? { list: phase.list, notice: phase.notice } : phase.name === 'loading' ? phase.kept : undefined;
  const notice = above?.notice;
  const isOffline = notice?.is === 'offline';
  const isBooking = phase.name === 'booking';
  const isBelowLine = !notice && mine.length + ended.length > 0;
  return (
    <>
      {/* A new plate for each case: only what appears can get the focus and is read out. The one for the connection stays in place. */}
      {above && notice && <AboveList key={`${notice.is === 'connected' ? 'offline' : notice.is} ${actions.state.outages}`} notice={notice} list={above.list} actions={actions} />}
      <div className={`wrap ${isBelowLine ? 'below-line' : ''}`}>
        <MinutesChoice chosen={minutes} isOff={isBooking || isOffline} onChoose={actions.choose} />
        <div className="checked">
          <p>{checkedText(list, isOffline)}</p>
          {/* Without a connection its space stays, so that no row moves when it is back. */}
          <span className={`checked-again ${isOffline ? 'is-hidden' : ''}`}>
            <Button look="link" isOff={!list || isBooking} onPress={actions.checkAgain}>{texts.again}</Button>
          </span>
        </div>
        {list && (list.rooms.length > 0
          ? <Board rooms={list.rooms} minutes={minutes} busy={isBooking ? phase.room.id : undefined} isOff={isOffline} onBook={actions.book} />
          : <NoRoom minutes={minutes} shorter={list.shorter} isOther={notice?.is === 'taken'} onShowShorter={actions.showShorter} />)}
      </div>
    </>
  );
}

function checkedText(list: FreeRooms | undefined, isOffline: boolean) {
  if (!list) return texts.looking;
  return list.rooms.length > 0 && !isOffline ? texts.checkedFree(list.checkedAt) : texts.checked(list.checkedAt);
}

function AboveList({ notice, list, actions }: { notice: ListNotice; list: FreeRooms; actions: Actions }) {
  const alsoRead = list.rooms.length === 0 ? noRoomTexts : undefined;
  // Who has another room, or may have one, is not told that they have none.
  const { mine, unanswered } = actions.state;
  const without = (text: string) => (mine.length > 0 || unanswered.some(({ isDenied }) => !isDenied) ? text : `${text} ${texts.noRoomYet}`);
  const offline = { title: texts.offline, text: texts.offlineListText(list.checkedAt) };
  const space = 'keepsSpace' in notice && notice.keepsSpace ? { keepsSpaceOf: offline } : {};
  switch (notice.is) {
    case 'taken':
      return (
        <Notice title={texts.taken(notice.room.name)} text={without(texts.takenText)} alsoRead={alsoRead} {...space} />
      );
    case 'offline':
      return <Notice {...offline} />;
    case 'connected':
      return <Notice title={texts.connected} keepsSpaceOf={offline} />;
    case 'not-booked':
    case 'refused':
      return (
        <Notice title={texts.notBooked(notice.room.name)} text={notice.is === 'refused' ? without(texts.refusedText) : texts.notBookedText} {...space}>
          <Button look="on-plate" onPress={() => actions.book(notice.room)}>{texts.tryRoom(notice.room.name)}</Button>
        </Notice>
      );
  }
}

function Alone({ notice, actions }: { notice: AloneNotice; actions: Actions }) {
  const back = <Button look="on-plate" onPress={actions.backToList}>{texts.back}</Button>;
  const tryAgain = <Button look="on-plate" onPress={actions.backToList}>{texts.tryAgain}</Button>;
  switch (notice.is) {
    case 'checking':
      return <Notice isAlone title={texts.checking} text={(notice.isReloaded ? texts.checkingReloadText : texts.checkingText)(notice.room.name)} />;
    case 'maybe-yours':
      return <Notice isAlone title={texts.unsure(notice.room.name)} text={texts.unsureTakenText(notice.room.name)}>{back}</Notice>;
    case 'taken-again':
      return <Notice isAlone title={texts.takenAgain(notice.room.name)} text={texts.takenAgainText}>{back}</Notice>;
    case 'unknown':
    case 'unknown-refused':
      return (
        <Notice isAlone title={texts.unsure(notice.room.name)} text={notice.is === 'unknown' ? texts.unsureText : texts.unsureDeviceText}>
          <Button look="on-plate" onPress={actions.lookUp}>{texts.again}</Button>
        </Notice>
      );
    case 'not-loaded':
      return <Notice isAlone title={texts.notLoaded} text={texts.notLoadedText}>{tryAgain}</Notice>;
    case 'unknown-device':
      return <Notice isAlone title={texts.unknownDevice} text={texts.unknownDeviceText}>{tryAgain}</Notice>;
    case 'offline':
      return <Notice isAlone title={texts.offline} text={texts.offlineText}>{tryAgain}</Notice>;
  }
}

function moveFocus(on: FocusTarget) {
  const name = typeof on === 'object' ? `room-${on.room}` : on;
  const target = [...document.querySelectorAll<HTMLElement>('[data-focus]')].find(({ dataset }) => dataset.focus === name);
  target?.focus();
  // What has just happened stands at the top.
  if (on === 'result' || on === 'title') window.scrollTo(0, 0);
}
