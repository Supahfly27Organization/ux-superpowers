import { test, expect } from '@playwright/test';

// Answers, presses and other people in random orders, against the built app. The server, its answers and the person live in the page, so
// that a step takes some milliseconds. The clock of the page stands still between the steps. ORDERS_SEED=7 runs only that round.

const only = Number(process.env.ORDERS_SEED) || undefined;
const first = only ?? (Number(process.env.ORDERS_START) || 1);
const ROUNDS = only ? 1 : 5;
const GROUPS = only ? 1 : 8;

interface World {
  /** Does one thing. Says how far the clock has to go on after it. */
  step: () => number;
  /** From now on, everybody only waits for the app: all is answered, and nothing gets lost. */
  end: () => void;
  /** What is wrong on the screen now. */
  faults: () => string[];
  log: string[];
  free: () => string[];
}

/** Runs in the page before the app. */
function makeWorld(seed: number) {
  // mulberry32, adapted from https://gist.github.com/tommyettinger/46a874533244883189143505d203312c (CC0)
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const pick = <T>(all: T[]) => all[Math.floor(random() * all.length)]!;
  const log: string[] = [];
  const rooms = ['Alder', 'Birch', 'Maple', 'Elm'];
  /** Who has a room. */
  const held = new Map<string, 'me' | 'other'>();
  /** Rooms for which the server has said 201. */
  const confirmed = new Set<string>();
  /** The server is still at work on these, although the app has got a failure. */
  const late: { room: string; until: number }[] = [];
  const waiting: { name: string; room?: string; settle: (how: string) => void }[] = [];
  /** What came of the last requests for the free rooms: one, or two at once. */
  let looks: string[] = [];
  let isEnding = false;
  const isFree = (room: string) => !held.has(room);
  const bookNow = (room: string) => {
    if (isFree(room)) held.set(room, 'me');
  };
  const arrive = (one: (typeof late)[number]) => {
    late.splice(late.indexOf(one), 1);
    log.push(`${one.room} is booked late`);
    bookNow(one.room);
  };
  /** What was due while the clock went on. */
  const catchUp = () => late.filter(({ until }) => until <= Date.now()).forEach(arrive);
  /** The next meeting in Elm. After some steps, less than 30 minutes are left, and the server does not list it any more. */
  const meeting = Date.now() + 30 * 60_000 + 15_000;
  const isLong = (room: string) => room !== 'Elm' || meeting - Date.now() >= 30 * 60_000;
  const until = (room: string) => (room === 'Elm' ? meeting : Date.now() + 5 * 3_600_000);
  const listed = () => rooms.filter((room) => isFree(room) && isLong(room));
  const list = () => JSON.stringify(listed().map((name, i) => ({ id: name, name, floor: i, seats: 4, freeUntil: new Date(until(name)).toISOString() })));

  window.fetch = (_address, init) => new Promise<Response>((resolve, reject) => {
    const room = init?.method === 'POST' ? (JSON.parse(init.body as string) as { roomId: string }).roomId : undefined;
    const pressed = Date.now();
    catchUp();
    const known = list(); // What the server knows now, however late it arrives.
    if (!room && !waiting.some((one) => !one.room)) looks = [];
    const one = {
      name: room ? `POST ${room}` : 'GET', room,
      settle: (how: string) => {
        if (!waiting.includes(one)) return;
        waiting.splice(waiting.indexOf(one), 1);
        log.push(`${one.name} ${how}`);
        if (!room) looks.push(how);
        if (how === '401') return resolve(new Response(null, { status: 401 }));
        if (!room) return how === 'lost' ? reject(new TypeError('Failed to fetch')) : resolve(new Response(known));
        if (how === 'answered') {
          if (!isFree(room)) return resolve(new Response(null, { status: 409 }));
          held.set(room, 'me');
          confirmed.add(room);
          return resolve(new Response(JSON.stringify({ start: new Date().toISOString(), end: new Date(Date.now() + 30 * 60_000).toISOString() }), { status: 201 }));
        }
        if (how.includes('later')) late.push({ room, until: pressed + 9_000 });
        else if (how.includes('booked')) bookNow(room);
        return how.startsWith('401') ? resolve(new Response(null, { status: 401 })) : reject(new TypeError('Failed to fetch'));
      },
    };
    waiting.push(one);
    init?.signal?.addEventListener('abort', () => one.settle(room ? pick(['lost', 'lost, but booked']) : 'lost'));
  });

  const text = () => document.querySelector('main')?.innerText ?? '';
  const buttons = () => [...document.querySelectorAll<HTMLElement>('main button:not([aria-disabled]), main input:not(:disabled)')].filter((one) => !one.innerText.startsWith('Load the page'));

  const world: World = {
    log,
    free: listed,
    end: () => {
      isEnding = true;
      late.splice(0).forEach((one) => bookNow(one.room));
    },
    step: () => {
      catchUp();
      if (isEnding) {
        waiting[0]?.settle('answered');
        return waiting.length > 0 ? 0 : 2_000;
      }
      const events = [
        () => 1_000 + Math.floor(random() * 3) * 1_500,
        () => {
          log.push('return');
          document.dispatchEvent(new Event('visibilitychange'));
          return 0;
        },
        () => {
          const room = pick(rooms);
          if (isFree(room)) held.set(room, 'other');
          else if (!waiting.some((one) => one.room === room) && !late.some((one) => one.room === room)) {
            held.delete(room);
            confirmed.delete(room);
          }
          log.push(`${room} is ${isFree(room) ? 'free' : 'taken'}`);
          return 0;
        },
      ];
      const press = () => {
        const all = buttons();
        const books = all.filter((one) => /^(Book|Try)\s/.test(one.innerText));
        const one = pick([...all, ...books, ...books, ...books]);
        log.push(`press "${one.innerText || (one as HTMLInputElement).parentElement!.innerText}"`);
        one.click();
        return 0;
      };
      if (buttons().length > 0) events.push(press, press, press);
      if (late.length > 0) events.push(() => (arrive(pick(late)), 0));
      if (waiting.length > 0) {
        const settle = () => {
          const one = pick(waiting);
          one.settle(pick(one.room ? ['answered', 'answered', 'lost', 'lost, but booked', '401', '401, but booked', 'lost, and booked later'] : ['answered', 'answered', 'answered', 'lost', '401']));
          return 0;
        };
        events.push(settle, settle, settle, settle);
      }
      const wait = pick(events)();
      if (wait > 0) log.push(`${wait / 1000} s`);
      return wait;
    },
    faults: () => {
      const shown = text().replace(/\s+/g, ' ');
      const found: string[] = [];
      if (waiting.filter(({ room }) => room).length > 1) found.push('two bookings at once');
      // With 60 minutes the app asks for two lists at once, and may say this until both have come.
      const isAsking = waiting.some(({ room }) => !room);
      if (shown.includes('We could not look up') && !isAsking && looks.length > 0 && looks.every((how) => how === 'answered')) found.push('the server has sent a list');
      const mine = rooms.filter((room) => held.get(room) === 'me');
      const isSign = document.querySelector('.sign') !== null;
      for (const room of rooms) {
        if (isSign && shown.startsWith(`Booked ${room}`) && !confirmed.has(room) && held.get(room) === 'me') found.push(`${room} is shown as booked without a yes of the server`);
        if (shown.includes(`${room} was not booked`) && (mine.includes(room) || late.some((one) => one.room === room))) found.push(`${room} was booked`);
      }
      if (shown.includes('Nothing was booked') && mine.length > 0) found.push(`${mine.join()} was booked`);
      // Whatever belongs to the person has its name on the screen, but for the sign of another room. It is not named by a row of the list.
      const rows = [...document.querySelectorAll('.board h3')].map((one) => (one as HTMLElement).innerText);
      const names = [...document.querySelectorAll<HTMLElement>('.yours, .maybe, .notice, .book-button-busy')].map((one) => one.textContent).join(' ');
      if (!isSign) for (const room of mine) if (!names.includes(room)) found.push(`nothing says that ${room} is or may be theirs${rows.includes(room) ? ', and it is in the list' : ''}`);
      return found;
    },
  };
  Object.assign(window, { world });
}

for (let group = 0; group < GROUPS; group += 1) {
  test(`whatever comes first, nobody loses a room without a word (${group + 1})`, async ({ context }) => {
    test.setTimeout(90_000);
    for (let seed = first + group * ROUNDS; seed < first + (group + 1) * ROUNDS; seed += 1) {
      const round = await context.newPage();
      await round.clock.install({ time: new Date('2027-01-11T14:10:00+01:00') });
      await round.addInitScript(makeWorld, seed);
      // The clock belongs to the context: without this, a round starts otherwise alone than after others, and ORDERS_SEED proves nothing.
      await round.clock.pauseAt(new Date('2027-01-11T14:10:00+01:00'));
      await round.goto('/');
      await round.clock.pauseAt(new Date('2027-01-11T14:10:05+01:00'));
      const act = async (what: 'step' | 'end') => {
        const wait = await round.evaluate((name) => (window as unknown as { world: World }).world[name]() ?? 0, what);
        // Also without waiting, the app has to come to an end with what the answer brought.
        await round.clock.runFor(wait + 1);
        const { faults, log } = await round.evaluate(() => {
          const { world } = window as unknown as { world: World };
          return { faults: world.faults(), log: world.log };
        });
        expect(faults, `ORDERS_SEED=${seed} fails after: ${log.join(', ')}`).toEqual([]);
      };
      for (let step = 0; step < 45; step += 1) await act('step');
      await act('end');
      for (let step = 0; step < 25; step += 1) await act('step');
      // Nothing is open any more. A press on whatever leads to the list, and the list has what the server has.
      for (const name of ['Back to the free rooms', 'Try again', 'Check again']) {
        const button = round.getByRole('button', { name, exact: true });
        if (await button.isVisible()) await button.click();
        for (let step = 0; step < 4; step += 1) await act('step');
      }
      // Without a list, a round may only end on the sign of a room or where the person has to sign in again.
      const list = round.getByText(/Free when checked|Checked at/);
      const end = list.or(round.locator('.sign')).or(round.getByRole('button', { name: 'Load the page again' }));
      await expect(end.first(), `ORDERS_SEED=${seed} has no way out`).toBeVisible();
      if (await list.isVisible()) {
        const free = await round.evaluate(() => (window as unknown as { world: World }).world.free());
        await expect(round.getByRole('heading', { level: 3 }), `ORDERS_SEED=${seed}`).toHaveText(free);
      }
      if (only) console.log(await round.evaluate(() => (window as unknown as { world: World }).world.log.join(', ')));
      await round.close();
    }
  });
}
