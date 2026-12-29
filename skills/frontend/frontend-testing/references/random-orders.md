# A test with random orders of events

In the first app that was made with this plugin, a screen that waits for answers had three faults that all ordinary tests had missed.
Each needed a late answer, a lost connection and a press in between, in an order that nobody had thought of.

## When it pays off

- Two requests can be under way at the same time, or a person can press or type while one is.
- The screen asks again by itself: after a while, when the tab comes back, when the connection returns.

It does not pay off for a form that is locked until its only answer comes. There, name the few orders and test each.

## How to write it

1. **List the events:** each press, each change of a field, and for every open request "is answered" and "is lost". The test holds the
   answers back and lets them go one by one, in any order.
2. **Write what always holds,** taken from the criteria and not from the code. Two kinds: at every moment ("one yes at most is on its
   way") and at the end, when nothing is open any more ("the page shows what the server knows"). Without the second kind, a screen
   that ends with an old answer passes.
3. **Let the answer of the test hold what the server knew when it got the request,** so that a late one is really old. Follow each
   request by itself, not by its address: an earlier request for the same thing is an old one too, and its answer must not count.
4. **Test the component or its state,** not the browser: a round has to take a few hundredths of a second.
5. **Keep it repeatable.** A fixed number of rounds, with the seeds from 1 on, so that every run checks the same orders, here and in CI.
   Do not end it by a clock: a slow computer would check less, and nobody would see it. A failure prints its seed and the steps.
6. **Give this one test more time,** as the third argument of `test`. The limit of Vitest and Jest is 5 seconds, for a whole test.
7. **See it fail:** take away what protects against late answers, in a copy, and see that it is noticed.

When it finds something, write that order as an ordinary test with a name, and report the fault with the steps.

## The helper

Needs nothing but the test tool, Vitest or Jest. When an agent runs Vitest, it hides what passed tests print. To see the line
with the rounds: `npx --no-install vitest run --reporter=verbose`.

```ts
// src/test/randomOrders.ts
/**
 * Numbers from 0 to 1 that are the same for the same seed. This is mulberry32, adapted from
 * https://gist.github.com/tommyettinger/46a874533244883189143505d203312c (CC0).
 */
function numbersFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export type Pick = <T>(choices: T[]) => T;

/**
 * Runs `round` with the seeds 1, 2, 3 and so on, and prints which ones ran. ORDERS_SEED=7 runs only that one, and
 * ORDERS_START=5000 begins there. A failure names its seed and the steps up to it.
 */
export async function inRandomOrders(round: (pick: Pick, log: (step: string) => void) => Promise<void>, rounds = 50) {
  const only = Number(process.env.ORDERS_SEED) || null;
  const first = only ?? (Number(process.env.ORDERS_START) || 1);
  const last = only ?? first + rounds - 1;
  for (let seed = first; seed <= last; seed += 1) {
    const next = numbersFrom(seed);
    const steps: string[] = [];
    try {
      await round((choices) => choices[Math.floor(next() * choices.length)]!, (step) => steps.push(step));
    } catch (error) {
      throw new Error(`ORDERS_SEED=${seed} fails after: ${steps.join(', ')}\n${error}`, { cause: error });
    }
  }
  console.log(`Random orders: ${last - first + 1} rounds, seeds ${first} to ${last}`);
}
```

To run one round again, or others than usual while you write the test:

```bash
ORDERS_SEED=7 npx --no-install vitest run
ORDERS_START=5000 npx --no-install vitest run
```

```powershell
$env:ORDERS_SEED = 7; npx --no-install vitest run; Remove-Item Env:ORDERS_SEED
$env:ORDERS_START = 5000; npx --no-install vitest run; Remove-Item Env:ORDERS_START
```

In PowerShell a variable stays set until it is removed, and then every later run has only that round.

## A test with it

The repair page asks for the state of a repair, again whenever somebody presses "Look again", and sends a yes to a question.

```tsx
// src/repairs/RepairPage.orders.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { inRandomOrders } from '../test/randomOrders.ts';
import { RepairPage } from './RepairPage.tsx';

test('whatever comes first, the page ends with what the shop knows @AC-yes-m3xk', () => inRandomOrders(async (pick, log) => {
  cleanup(); // Also after a round that failed.
  const shop = { question: true, yes: false };
  const waiting: { name: string; settle: (isLost: boolean) => void }[] = [];
  let sent = 0;
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    if (init?.method === 'POST') Object.assign(shop, { question: false, yes: true });
    const answer = JSON.stringify(shop); // What the shop knows now, however late it arrives.
    waiting.push({
      name: `${init?.method ?? 'GET'} ${sent += 1}`,
      settle: (isLost) => (isLost ? reject(new TypeError('Failed to fetch')) : resolve(new Response(answer))),
    });
  }));
  const press = (name: string) => {
    log(`press "${name}"`);
    return act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
  };
  const settle = async (isLost: boolean) => {
    const one = pick(waiting);
    waiting.splice(waiting.indexOf(one), 1);
    log(`${one.name} ${isLost ? 'is lost' : 'is answered'}`);
    await act(async () => { one.settle(isLost); });
  };

  render(<RepairPage ticket="4127" />);
  for (let step = 0; step < 8; step += 1) {
    const events = [() => press('Look again')];
    if (screen.queryByRole('button', { name: 'Yes, replace it' })) events.push(() => press('Yes, replace it'));
    if (waiting.length) events.push(() => settle(false), () => settle(true));
    await pick(events)();
    // Holds at every moment: one yes at most is on its way.
    expect(waiting.filter(({ name }) => name.startsWith('POST')).length).toBeLessThanOrEqual(1);
  }
  // Holds at the end: the last request was answered, and those before it say nothing any more.
  await press('Look again');
  const last = waiting.pop()!;
  await act(async () => { last.settle(false); });
  while (waiting.length) await settle(pick([true, false]));
  expect(Boolean(screen.queryByText('Thank you. We replace the chain too'))).toBe(shop.yes);
  expect(Boolean(screen.queryByRole('button', { name: 'Yes, replace it' }))).toBe(shop.question);
}), 30_000);
```

Without the check for late answers in `RepairPage`, round 7 fails, and the message holds all that is needed to repeat it:

```text
ORDERS_SEED=7 fails after: press "Look again", press "Look again", GET 3 is lost, GET 1 is answered, press "Yes, replace it",
press "Look again", GET 5 is answered, press "Look again", press "Look again", GET 6 is lost, GET 2 is answered, POST 4 is lost
```

GET 2 was sent before the yes and answered after it: the page asked the question again.
