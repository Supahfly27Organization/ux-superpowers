# Example: choosing a time to enter a museum

The ticket page of a museum needs a choice of entry times. A time without enough places cannot be chosen. The handoff has passed. The
site uses React with TypeScript.

## The search

| Looked in | For | Found |
|---|---|---|
| `src/ui/` | choice, radio, option, chip | `Choice.tsx`: a group of radio buttons with a title. Options can be off |
| `src/` | time, slot, `type="radio"`, `role="radio` | `src/shop/Delivery.tsx` uses `Choice` for two ways of delivery |
| `package.json` | libraries with components | none |

`Choice` has the role and the keys that are needed. It knows nothing about places that are left, and it should not: the shop uses it too.
So the new part is **built from** `Choice` and is no variant of it. `Choice` stays as it is.

## The component

```tsx
// src/tickets/EntryTimes.tsx
import { Choice } from '../ui/Choice.tsx';
import './EntryTimes.css';

export interface EntryTime { time: string; left: number }

interface Props {
  times: EntryTime[];
  /** How many people come. A time with fewer places cannot be chosen. */
  people: number;
  value?: string;
  onChange: (time: string) => void;
}

export function EntryTimes({ times, people, value, onChange }: Props) {
  if (!times.length) return <p>No more entry today. Choose another day.</p>;
  const options = times.map(({ time, left }) => ({
    value: time,
    disabled: left < people,
    label: <>{time} <span className="entry-times-left">{placesText(left, people)}</span></>,
  }));
  return <Choice title="When do you want to come in?" options={options} value={value} onChange={onChange} />;
}

function placesText(left: number, people: number) {
  if (left === 0) return 'Sold out';
  return left < people ? `Only ${left} left` : `${left} left`;
}
```

There is one property `people` and no `isSoldOut`, `isTooFew` or `isEmpty`: these follow from the numbers and could contradict each other.

## The tests

```tsx
// src/tickets/EntryTimes.test.tsx
const times = [{ time: '10:00', left: 12 }, { time: '10:30', left: 0 }, { time: '11:00', left: 2 }, { time: '11:30', left: 8 }];

function Page({ people = 3 }) {
  const [time, setTime] = useState<string>();
  return <EntryTimes times={times} people={people} value={time} onChange={setTime} />;
}

test('with the keyboard: Tab goes in, arrows pass over times without room, Tab goes out', async () => {
  const user = userEvent.setup();
  render(<><Page /><button>Next</button></>);
  await user.tab();
  expect(screen.getByRole('radio', { name: '10:00 12 left' })).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('radio', { name: '11:30 8 left' })).toBeChecked();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
});

test.each([
  ['10:30 Sold out', 1],
  ['11:00 Only 2 left', 3],
])('"%s" says why it cannot be chosen by %i', async (name, people) => {
  render(<Page people={people} />);
  const time = screen.getByRole('radio', { name });
  await userEvent.click(time);
  expect(time).not.toBeChecked();
});

test('without any time it says what to do', () => {
  render(<EntryTimes times={[]} people={2} onChange={() => {}} />);
  expect(screen.getByText('No more entry today. Choose another day.')).toBeVisible();
});
```

## The look

In the browser, all states side by side at 360 and 1280 pixels. No test saw one fault: `Choice` makes an option that is off paler, and on the ground of this page the contrast of "Only 2 left" was below 4.5 to 1. It says why the time is off, so people have to
read it. `EntryTimes.css` now gives it `var(--color-ink)`.

## The node

Written last, after the tests:

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "PCMP-times-aaaa", "kind": "PCMP", "title": "EntryTimes", "deps": [],
      "files": ["src/tickets/EntryTimes.tsx", "src/tickets/EntryTimes.css"],
      "contract": {
        "props": {
          "times": "each entry time with the places that are left",
          "people": "how many come. A time with fewer places is off",
          "value": "the chosen time",
          "onChange": "called with the time"
        },
        "variants": [],
        "states": ["default", "hover", "focus", "chosen", "sold out", "too few places", "no times"],
        "reuses": ["src/ui/Choice.tsx"],
        "searched": ["src/ui/: choice, radio, option, chip", "src/: time, slot, type=radio", "package.json: libraries with components"]
      },
      "notes": "Built from Choice, which the shop uses too. Not a variant of it, because Choice should not know about places."
    }
  ]
}
```

`deps` holds the `CMP` that it builds. It is empty here only because the example does not show the design.

## The report

> `EntryTimes` is built from `Choice`, which I did not change. Four new tests, one with the keyboard only. All failed first. All tests, the
> type check and the build pass. `ux lint tickets` has no error and one note: `EntryTimes.css` has 6 pixels between the time and the
> places, which no token has. The design shows it like this, so I left it.
>
> I looked at all states in Chromium at 360 and 1280 pixels, not in other browsers.
>
> For the main session: `PCMP-times-aaaa` has its contract, so `handoff` has to be signed again.
