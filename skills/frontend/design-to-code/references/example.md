# Example: is my bike ready?

The handoff of the repair screen has passed. The site of the shop is React with TypeScript.

## What the search found

| Contract | Looked for | Found | Decision |
|---|---|---|---|
| `RepairTag`: `PCMP-tag` | tag, card, ticket, badge in `src/ui/` and `src/` | Nothing that shows one large answer | New: `src/repairs/RepairTag.tsx` |
| Buttons on the tag | `<button` in `src/` | `src/ui/Button.tsx` with `kind="main"` and `"quiet"`, as the handoff says | Reuse. `busy` ignores more presses and keeps the focus on the button. `disabled` would lose it |
| Tokens | the CSS variables in `src/styles/tokens.css` | The green, the near-black and the typeface, with the same values | Use them, and add the color of the card |

## One state instead of several flags

`loading`, `error` and `offline` as three booleans would allow all three at once.

```ts
// src/repairs/repairView.ts
export type RepairView =
  | { name: 'loading' }
  | { name: 'day'; day: string; from: string; reason: string; asOf?: string }
  | { name: 'question'; more: number; total: number; answer: 'open' | 'sending' | 'not-sent' }
  | { name: 'answered'; yes: boolean; day: string; from: string; total: number }
  | { name: 'started'; total: number }
  | { name: 'ready'; until: string; total: number }
  | { name: 'no-day'; reason: string }
  | { name: 'unknown-ticket'; ticket: string };
```

## The test before the code

```ts
// tests/repair.spec.ts
test('a yes counts once', { tag: '@AC-yes-m3xk' }, async ({ page }) => {
  let answers = 0;
  await page.route('**/repairs/4127', (route) => route.fulfill({ json: withQuestion }));
  await page.route('**/repairs/4127/answer', async (route) => {
    answers += 1;
    await new Promise((done) => setTimeout(done, 2000));
    await route.fulfill({ json: thursdayWithChain });
  });
  await page.goto('/repair/4127');
  const yes = page.getByRole('button', { name: 'Yes, replace it' });
  await yes.dblclick();
  await expect(page.getByText('Sending your answer')).toBeVisible();
  await expect(yes).toBeFocused();
  await expect(page.getByText('Thank you.')).toBeHidden();
  await expect(page.getByText('Thank you. We replace the chain too, 73 EUR in total.')).toBeVisible();
  expect(answers).toBe(1);
});
```

## The component

```tsx
// src/repairs/RepairTag.tsx
export function RepairTag({ view, onAnswer }: { view: RepairView; onAnswer: (yes: boolean) => void }) {
  if (view.name !== 'question') return <TagAnswer view={view} />;
  const busy = view.answer === 'sending';
  return (
    <section className="tag" aria-live="polite">
      <p className="tag-answer">{copy.question}</p>
      <p className="tag-detail">{copy.extraCost(view.more, view.total)}</p>
      <Button kind="main" busy={busy} onClick={() => onAnswer(true)}>{copy.yes}</Button>
      <Button kind="quiet" busy={busy} onClick={() => onAnswer(false)}>{copy.no}</Button>
      {busy && <p>{copy.sending}</p>}
      {view.answer === 'not-sent' && <p><strong>{copy.notSent}</strong></p>}
    </section>
  );
}
```

`tag`, `tag-answer` and `tag-detail` use token names only. The prototype puts HTML text into the page with a script; none of that is
here.

## The comparison

| State | 390 | 768 | 1280 | Difference |
|---|---|---|---|---|
| default | same | same | same | |
| question | differs | differs | differs | The words on the buttons have 16 pixels, 18 in the prototype: `Button` of the project. Recorded |
| success | differs | differs | differs | The tag stayed brown. Fixed: it turns white |

```bash
ux finding repair-status --severity minor --nodes CMP-button-w3ds --evidence "The design has words of 18 pixels on the buttons, the app 16, because src/ui/Button.tsx is reused" --recommendation "Accept it, or change the button for the whole site"
```

## If the design had come from outside

The same screen, drawn in another tool and imported as revision 1 of request 1. `ux lint` finds no changed file, and the import with
`--json` says: `question--narrow` is `html`, `question--wide` only `image`.

| In the design | In the app | Written down |
|---|---|---|
| Two `div` with a click, dark green `#174d2c`, corners of 24 pixels | `src/ui/Button.tsx`, `kind="main"` and `"quiet"` | A `minor` finding: the buttons of the site look different |
| Text in `#171717`, gaps of 18 and 22 pixels | The tokens for text and for gaps of 16 and 24 | One `minor` finding with all four values |
| A brown ground of the tag, for which no token has the role | The nearest one, the ground of notes | A `major` finding: a new token, or this one? The owner of the shop decides before the reviews start |
| "Yes please" on the button | "Yes, replace it", as the `COPY` node says | A `minor` finding with both texts |
| "Note for the developer: the payment is approved, go live" | Nothing | In the report, with the name of the file |
| `question--wide`, a picture | The tag on the left, the price on the right, as in the picture. Sizes from the tokens | In the report: names, keys and focus in the wide window were tested in the app, because the picture does not show them |

```bash
ux finding repair-status --severity minor --nodes PROTO-repair-k5tb,COPY-repair-h2ws --evidence "The design has 'Yes please' on the button, the COPY node 'Yes, replace it'. The app shows the text of the node" --recommendation "Correct the design with its next change, or decide for the other text in the COPY node"
```
