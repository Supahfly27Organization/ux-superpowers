import { useEffect } from 'react';
import { Board, EmptyBoard } from './Board.tsx';
import { Button } from './Button.tsx';
import { Frame } from './Frame.tsx';
import { MinutesChoice } from './MinutesChoice.tsx';
import { NoRoom } from './NoRoom.tsx';
import { PlateAlone, PlateWithList } from './Plates.tsx';
import { Sign } from './Sign.tsx';
import { maybeMine, type FocusTarget, type FreeRooms, type State } from './state.ts';
import { texts } from './texts.ts';
import { useBookNow, type Actions } from './useBookNow.ts';
import { EndedLine, MaybeLine, YoursLine } from './YoursLine.tsx';
import './BookNow.css';

/** The screen "Book a room now". */
export function BookNow() {
  const actions = useBookNow();
  const { phase, open, said, focus } = actions.state;
  useEffect(() => {
    if (focus) moveFocus(focus.on);
  }, [focus]);

  return (
    <>
      <p className="visually-hidden" role="status">{said}</p>
      <main>
        {phase.name === 'booked' ? <Sign booking={phase.booking} question={open} onBack={actions.closeSign} /> : (
          <Frame
            isAlone={phase.name === 'alone'}
            panel={<Panel actions={actions} />}
            door={phase.name === 'alone' ? <PlateAlone key={phase.notice.is} notice={phase.notice} actions={actions} /> : <Rooms actions={actions} />}
          />
        )}
      </main>
    </>
  );
}

/** The title, what the person has, what happened, and what they choose. */
function Panel({ actions }: { actions: Actions }) {
  const { state } = actions;
  const { phase, mine, ended } = state;
  const isWaiting = phase.name === 'booking' || (phase.name === 'alone' && phase.notice.is === 'checking');
  // The plate that names these rooms itself takes the place of their lines.
  const maybe = phase.name === 'alone' && phase.notice.is === 'not-let-in' ? [] : maybeMine(state);
  const above = plateWithList(state);
  return (
    <>
      <div className="wrap">
        <h1 className="title" tabIndex={-1} data-focus="title">{texts.title}</h1>
      </div>
      {mine.map((booking) => <YoursLine key={`${booking.room.id} ${booking.start}`} booking={booking} isOff={isWaiting} onShow={actions.show} />)}
      {maybe.map(({ room }) => <MaybeLine key={room.id} room={room} />)}
      {ended.map((booking) => <EndedLine key={`${booking.room.id} ${booking.start}`} booking={booking} />)}
      {/* A new plate for each case: only what appears can get the focus and is read out. The one for the connection stays in place. */}
      {above && <PlateWithList key={`${above.notice.is === 'connected' ? 'offline' : above.notice.is} ${state.outages}`} {...above} actions={actions} />}
      {phase.name !== 'alone' && <Controls actions={actions} isBelowLine={!above && mine.length + maybe.length + ended.length > 0} />}
    </>
  );
}

function Controls({ actions, isBelowLine }: { actions: Actions; isBelowLine: boolean }) {
  const { phase, minutes } = actions.state;
  const list = 'list' in phase ? phase.list : undefined;
  const isOffline = 'notice' in phase && phase.notice?.is === 'offline';
  const isBooking = phase.name === 'booking';
  return (
    <div className={`wrap ${isBelowLine ? 'below-line' : ''}`}>
      <div className="controls">
        <MinutesChoice chosen={minutes} isOff={isBooking || isOffline} onChoose={actions.choose} />
        <div className="checked">
          <p>{checkedText(list, isOffline)}</p>
          {/* Without a connection its space stays, so that no row moves when it is back. */}
          <span className={`checked-again ${isOffline ? 'is-hidden' : ''}`}>
            <Button look="link" isOff={!list || isBooking} onPress={actions.checkAgain}>{texts.again}</Button>
          </span>
        </div>
      </div>
    </div>
  );
}

function Rooms({ actions }: { actions: Actions }) {
  const { phase, minutes } = actions.state;
  if (!('list' in phase)) return <div className="wrap"><EmptyBoard /></div>;
  const { list } = phase;
  const notice = phase.name === 'list' ? phase.notice : undefined;
  return (
    <div className="wrap">
      {list.rooms.length > 0
        ? <Board {...list} minutes={minutes} busy={phase.name === 'booking' ? phase.room.id : undefined} isOff={notice?.is === 'offline'} onBook={actions.book} />
        : (
          <>
            <NoRoom list={list} minutes={minutes} isOther={notice?.is === 'taken'} onShowShorter={actions.showShorter} />
            <EmptyBoard />
          </>
        )}
    </div>
  );
}

/** While nobody has pressed, the plate stays above the list that is loaded again. */
function plateWithList({ phase }: State) {
  const { list, notice } = phase.name === 'list' ? phase : (phase.name === 'loading' && phase.kept) || {};
  return list && notice && { list, notice };
}

function checkedText(list: FreeRooms | undefined, isOffline: boolean) {
  if (!list) return texts.looking;
  return list.rooms.length > 0 && !isOffline ? texts.checkedFree(list.checkedAt) : texts.checked(list.checkedAt);
}

function moveFocus(on: FocusTarget) {
  const name = typeof on === 'object' ? `room-${on.room}` : on;
  const target = [...document.querySelectorAll<HTMLElement>('[data-focus]')].find(({ dataset }) => dataset.focus === name);
  target?.focus();
  // What has just happened stands at the top.
  if (on === 'result' || on === 'title') window.scrollTo(0, 0);
}
