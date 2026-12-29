import type { Minutes } from '../api/server.ts';

// All texts of the screen. The words are approved: COPY-book-ql2i in docs/ux-superpowers/features/book-a-room/copy.json.

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const time = (milliseconds: number) => clock.format(milliseconds);
const together = new Intl.ListFormat('en', { type: 'conjunction' });
const roomsAre = (count: number) => (count === 1 ? '1 room is' : `${count} rooms are`);

export const texts = {
  title: 'Book a room now',
  minutesQuestion: 'For how long?',
  minutes: (minutes: Minutes) => `${minutes} minutes`,
  checkedFree: (at: number) => `Free when checked at ${time(at)}`,
  checked: (at: number) => `Checked at ${time(at)}`,
  looking: 'Looking for free rooms',
  again: 'Check again',

  floor: 'Floor',
  floorUnknown: 'floor not known',
  freeUntil: 'free until',
  freeFor: (minutes: Minutes) => `free for ${minutes} minutes`,
  seats: (seats: number) => `${seats} seats`,
  book: 'Book',
  booking: 'Booking',
  free: (count: number, minutes: Minutes) => `${roomsAre(count)} free for ${minutes} minutes`,

  booked: 'Booked',
  yoursUntil: 'Yours until',
  yoursFor: 'Yours for',
  shortMinutes: (minutes: Minutes) => `${minutes} min`,
  from: (start: number) => `from ${time(start)}`,
  wrongRoom: 'Wrong room? Cancel it in Outlook.',
  back: 'Back to the free rooms',
  backTo: (room: string) => `Back to ${room}`,
  yourRoom: (room: string) => `Your booking, ${room}`,
  youBookedUntil: (room: string, end: number) => `You booked ${room} until ${time(end)}`,
  youBookedFor: (room: string, minutes: Minutes, start: number) => `You booked ${room} for ${minutes} minutes from ${time(start)}`,
  show: 'Show',
  ended: (room: string) => `Your booking of ${room} has ended.`,
  gone: (room: string) => `${room} is no longer booked for you.`,
  maybeLine: (room: string) => `${room} may be yours. Look in Outlook.`,

  none: (minutes: Minutes) => `No room is free for ${minutes} minutes`,
  noneOther: (minutes: Minutes) => `No other room is free for ${minutes} minutes`,
  noneHint: 'Check again in a few minutes.',
  shorter: (count: number) => `${roomsAre(count)} free for 30.`,
  noShorter: 'None is free for 30 either.',
  showShorter: 'Show rooms for 30 minutes',

  taken: (room: string) => `${room} was already taken`,
  takenText: 'Somebody else was faster.',
  nothingBooked: 'Nothing was booked.',
  notBooked: (room: string) => `${room} was not booked`,
  notBookedText: (at: number) => `The server did not confirm the booking, and the room was still free at ${time(at)}.`,
  refusedText: 'The server refused the booking.',
  tryRoom: (room: string) => `Try ${room} again`,
  checking: 'No answer yet',
  checkingText: (room: string) => `The server did not confirm the booking. We are looking up if ${room} is still free.`,
  checkingReloadText: (room: string) => `The page was loaded again before it was clear if ${room} is yours. We are looking up if it is still free.`,
  unsure: (room: string) => `We do not know if ${room} is yours`,
  unsureTakenText: (room: string, minutes: Minutes, at: number) =>
    `The server did not confirm the booking, and at ${time(at)} ${room} was no longer free for ${minutes} minutes. Look in Outlook before you go in or book another room.`,
  unsureText: (room: string) =>
    `We could not look up if ${room} is still free, and keep trying. Look in Outlook before you go in or book another room.`,
  unsureDeniedText:
    'The server does not let you in, so we could not look it up. Look in Outlook before you go in or book another room. Your sign-in may have expired. Load the page again and sign in. On a phone, check too that you are on the company Wi-Fi.',
  takenAgain: (room: string) => `${room} was already taken, perhaps by you`,
  takenAgainText: 'Your earlier try may have worked. Look in Outlook before you go in or book another room.',
  notLoaded: 'The free rooms could not be loaded',
  notLoadedText: 'The server sent no list.',
  denied: 'The server does not let you in',
  deniedMaybe: (rooms: string[]) => `${together.format(rooms)} may be yours`,
  deniedMaybeText:
    'The server does not let you in. Look in Outlook before you go in or book another room. Your sign-in may have expired. Load the page again and sign in. On a phone, check too that you are on the company Wi-Fi.',
  deniedText: 'Your sign-in may have expired. Load the page again and sign in. On a phone, check too that you are on the company Wi-Fi.',
  loadPage: 'Load the page again',
  offline: 'No connection',
  offlineListText: (at: number) =>
    `You cannot book right now. These rooms were free at ${time(at)}. The list loads again when the connection is back.`,
  offlineText: 'The free rooms load when the connection is back.',
  connected: 'The connection is back.',
  tryAgain: 'Try again',
};
