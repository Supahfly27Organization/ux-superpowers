import type { Minutes } from '../api/server.ts';

// All texts of the screen. The words are approved: COPY-book-m77h in design.json, and the table in handoff.md, both in
// docs/ux-superpowers/features/book-now/.

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const time = (milliseconds: number) => clock.format(milliseconds);
const roomsAre = (count: number) => (count === 1 ? '1 room is' : `${count} rooms are`);

export const texts = {
  title: 'Book a room now',
  minutesQuestion: 'For how long?',
  minutes: (minutes: Minutes) => `${minutes} minutes`,
  checkedFree: (at: number) => `Free now, checked at ${time(at)}`,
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
  yourRoom: (room: string) => `Your room, ${room}`,
  isYoursUntil: (room: string, end: number) => `${room} is yours until ${time(end)}`,
  isYoursFor: (room: string, minutes: Minutes, start: number) => `${room} is yours for ${minutes} minutes from ${time(start)}`,
  show: 'Show',
  ended: (room: string) => `Your booking of ${room} has ended.`,
  gone: (room: string) => `${room} is no longer booked for you. It is free again.`,

  none: (minutes: Minutes) => `No room is free for ${minutes} minutes`,
  noneOther: (minutes: Minutes) => `No other room is free for ${minutes} minutes`,
  noneHint: 'Check again in a few minutes.',
  shorter: (count: number) => `${roomsAre(count)} free for 30.`,
  noShorter: 'None is free for 30 either.',
  showShorter: 'Show rooms for 30 minutes',

  noRoomYet: 'You have no room yet.',
  taken: (room: string) => `${room} was just taken`,
  takenText: 'Somebody else was faster.',
  notBooked: (room: string) => `${room} was not booked`,
  notBookedText: 'The server did not answer, and the room is still free.',
  refusedText: 'The server refused the booking.',
  tryRoom: (room: string) => `Try ${room} again`,
  checking: 'No answer yet',
  checkingText: (room: string) => `The server did not answer. We are looking up if ${room} is still free.`,
  checkingReloadText: (room: string) => `The page was loaded again before the server answered. We are looking up if ${room} is still free.`,
  unsure: (room: string) => `We do not know if ${room} is yours`,
  unsureTakenText: (room: string) =>
    `The server did not answer, and ${room} is taken now, perhaps by you. Look in Outlook before you go in or book another room.`,
  unsureText: 'We cannot reach the server. Look in Outlook before you go in or book another room. We check again when the connection is back.',
  unsureDeviceText:
    'The server does not know this device. Look in Outlook before you go in or book another room. Connect to the company Wi-Fi, then check again.',
  takenAgain: (room: string) => `${room} is taken, perhaps by you`,
  takenAgainText: 'Your first try may have worked. Look in Outlook before you go in or book another room.',
  notLoaded: 'The free rooms could not be loaded',
  notLoadedText: 'The server did not answer.',
  unknownDevice: 'The server does not know this device',
  unknownDeviceText: 'Nothing was booked. Connect to the company Wi-Fi, then try again.',
  offline: 'No connection',
  offlineListText: (at: number) =>
    `You cannot book right now. These rooms were free at ${time(at)}. The list loads again when the connection is back.`,
  offlineText: 'The free rooms load when the connection is back.',
  connected: 'The connection is back.',
  tryAgain: 'Try again',
};
