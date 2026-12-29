# Example: ordering a pickup

A small shop orders a van that picks up its parcels. The contract is `backend/openapi.json`, written by the server. The client is React with
TypeScript in `web/`, and the project has no generator for types.

## The node

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-pickup-aaaa", "kind": "REQ", "title": "Order a van for the parcels", "deps": [] },
    {
      "id": "API-pickup-aaaa", "kind": "API", "title": "Order a pickup", "deps": ["REQ-pickup-aaaa"],
      "contract": { "file": "backend/openapi.json", "operation": "POST /depots/{depot}/pickups" },
      "request": "The day and the number of parcels", "response": "201 with the pickup and its time window",
      "failures": {
        "422 day-full": "error: the van is full on that day. Nothing was ordered",
        "403": "permission-denied",
        "no answer after 10 seconds, 408, 5xx, 201 with a body that is no pickup": "loading: checking. Then success, or error: the list shows no van for that day, or nobody knows"
      }
    }
  ]
}
```

The request is confirmed, the time is not. So it stands only in `handoff-notes.md`:

> API-pickup-aaaa assumes that a pickup is not stored later than 10 seconds after the request has failed.

## Types that cannot drift away

```ts
// web/src/backend/pickups.ts
/** Schema `Pickup`. */
export interface Pickup { number: string; day: string; parcels: number; window: { from: string; to: string } | null }
```

```ts
// web/src/backend/contract.test.ts
import contract from '../../../backend/openapi.json';

test('Pickup is still what the code expects', () => {
  const { required, properties } = contract.components.schemas.Pickup;
  expect([...required].sort()).toEqual(['day', 'number', 'parcels', 'window']);
  expect(properties.parcels.type).toBe('integer');
  expect(properties.window.nullable).toBe(true);
});
```

## One request, one kind of result

```ts
export type Ordered = { is: 'ordered'; pickup: Pickup } | { is: 'day-full' } | { is: 'not-allowed' } | { is: 'refused' } | { is: 'unknown' };

export async function orderPickup(depot: string, day: string, parcels: number): Promise<Ordered> {
  const answer = await ask(`/depots/${encodeURIComponent(depot)}/pickups`, { method: 'POST', body: JSON.stringify({ day, parcels }) });
  if (!answer) return { is: 'unknown' }; // No connection, or 10 seconds are over.
  const { status, body } = answer;
  if (status === 201) return isPickup(body) ? { is: 'ordered', pickup: body } : { is: 'unknown' };
  if (status === 422) return { is: 'day-full' };
  if (status === 403) return { is: 'not-allowed' };
  return { is: status >= 400 && status < 500 && status !== 408 ? 'refused' : 'unknown' };
}
```

`ask` is the helper of the project. It got the time limit, which also holds for the body, and gives a body that is no JSON as `undefined`.

## Finding out

```ts
/** Looks for the pickup until the server can no longer store it. Orders nothing. */
export async function findPickup(depot: string, day: string, failedAt: number): Promise<'none' | 'unknown' | Pickup> {
  for (;;) {
    const isLast = Date.now() > failedAt + STORED_BY;
    const list = await readPickups(depot, day);
    const found = list?.find((one) => one.day === day);
    if (found) return found;
    if (isLast) return list ? 'none' : 'unknown';
    await pause(2000);
  }
}
```

A shop has one pickup for each day, so the day is enough to recognize it. Where that is not so, send a number of your own with the request, if
the contract has a field for it, and look for that number.

| Moment | What people read |
|---|---|
| Sent | Ordering the van |
| No answer | We are checking if the van is ordered. Please do not order again |
| Found | The van comes on Thursday, 9 to 11. Without a `window`: The van comes on Thursday, the time is not set yet |
| The time is over, and it is not there | The list shows no van for Thursday. "Order again" |
| The list cannot be read either | We do not know if the van is ordered. "Check again" |

If "Order again" is refused, the app looks for the pickup too: the first order may have been stored after all. If it finds none, people
read the refusal, "The van is full on Thursday", and not "Order again".

## The test that matters most

```ts
test('an order that is stored late is found, and is sent only once', async () => {
  const depot = fakeDepot({ answer: 'lost', storedAfter: 4000 });
  const result = await orderAndFindOut(depot);
  expect(depot.orders).toBe(1);
  expect(result).toMatchObject({ is: 'ordered' });
});
```

## What went to the server team

> 1. How long can the server still store a pickup when the connection has broken or it answered with 5xx? We assume 10 seconds.
> 2. The contract names no `401`. What does the server answer when the sign-in is over?
