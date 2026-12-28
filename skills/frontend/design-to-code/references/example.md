# Example: is my bike ready?

The handoff of the repair screen has passed. The site of the shop is React with TypeScript.

## What the search found

| Contract | Looked for | Found | Decision |
|---|---|---|---|
| `RepairTag` | tag, card, ticket, badge in `src/ui/` and `src/` | Nothing that shows one large answer | New: `src/repairs/RepairTag.tsx` |
| Buttons on the tag | `<button` in `src/` | `src/ui/Button.tsx` with `kind="main"` and `"quiet"`, square corners | Reuse. Its `busy` keeps the focus, so no own version |
| Tokens | the CSS variables in `src/styles/tokens.css` | The green of the shop, with the same value | Keep its name, and add the four that are missing |

## One state instead of several flags

`loading`, `error` and `offline` as three booleans would allow all three at once.

```ts
// src/repairs/repairView.ts
export type RepairView =
  | { name: 'loading' }
  | { name: 'day'; day: string; from: string; reason: string; asOf?: string }
  | { name: 'question'; more: number; total: number; answering: boolean }
  | { name: 'started'; total: number }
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
    await route.fulfill({ json: readyOnThursday });
  });
  await page.goto('/repair/4127');
  const yes = page.getByRole('button', { name: 'Yes, replace it' });
  await yes.dblclick();
  await expect(yes).toBeDisabled();
  await expect(page.getByText('Thursday')).toBeHidden();
  await expect(page.getByText('Thursday')).toBeVisible();
  expect(answers).toBe(1);
});
```

## The component

```tsx
// src/repairs/RepairTag.tsx
export function RepairTag({ view, onAnswer }: { view: RepairView; onAnswer: (yes: boolean) => void }) {
  if (view.name !== 'question') return <TagAnswer view={view} />;
  return (
    <section className="tag" aria-live="polite">
      <p className="tag-answer">{copy.question}</p>
      <p className="tag-detail">{copy.extraCost(view.more, view.total)}</p>
      <Button kind="main" disabled={view.answering} onClick={() => onAnswer(true)}>{copy.yes}</Button>
      <Button kind="quiet" disabled={view.answering} onClick={() => onAnswer(false)}>{copy.no}</Button>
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
| question | same | same | same | Buttons are 48 pixels high, 44 in the prototype: `Button` of the project. Recorded |
| offline | differs | differs | differs | "as of 9:20" was missing. Fixed |

```bash
ux finding repair-status --severity minor --nodes CMP-tag-q7ze --evidence "The design has buttons 44 pixels high, the app 48, because src/ui/Button.tsx is reused" --recommendation "Accept it, or change the button for the whole site"
```
