# Example: a place in the swimming course

The critique of a prototype with which parents enroll a child in a swimming course. What `ux-reviewer` returned, shortened, and what the
main session did with it.

## What the reviewer got

The feature `enroll`, the check `ux-critique`, "a prototype" and a folder with 13 pictures: six states narrow and wide, `default` and
`full` also at 768, but `sending` only narrow. From the brief: parents enroll on the phone, mostly in the first ten minutes
after 8 pm on the day when enrollment opens. The office uses a program of its own, at a desk.

## How a suspicion became a finding, or not

| Suspicion | Question that decided it | Result |
|---|---|---|
| "Course S2" looks strange | Who meets it? A parent who does not know if the child belongs in S1 or S2 | Finding: a word of the pool |
| Lessons 1 to 10, and "from 7 September to 2 November" | Calculated again: ten weeks from 7 September end on 9 November | Finding: a wrong date |
| The wide window is almost empty | Is there a reason? The office does not use this screen, and parents come by phone. The brief confirms it | Dropped |
| The blue is a bit cold | Who is hurt by it? Nobody could be named | Dropped |
| "Waiting list" and "Enroll" are two equal buttons | What happens to whom? The waiting list gives up the held place at once | Finding: same look, other consequence |

## Findings

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| critical | SCR-enroll-t4mx | full, all widths: only "This course is full" and no button, so a parent at 8:05 pm has no way to another course or the waiting list and has to start again | Show the next course with a free place, and "Put us on the waiting list" |
| major | PROTO-enroll-h2vd | default, all widths: "Waiting list" looks like "Enroll" beside it, so a parent who presses the wrong one loses the place that was held for them | Make "Waiting list" a quiet link, and show it only when the course is full |
| major | PROTO-enroll-h2vd | default and success, all widths: "ten lessons, 7 September to 2 November" are nine Mondays, so a family plans its holiday over the last lesson | Write 9 November, and calculate the date from the number of lessons |
| minor | COPY-enroll-w5qa | default, all widths: "Course S2" does not say for whom it is, so parents compare course numbers with the paper from the pool | "For children who can swim 25 meters", with S2 behind it |

## Not checked

- `sending` was there only at 390 pixels.
- The state `full` came back from outside as a picture: whether its button is a button, and which token its red is, is open.

Verdict: fail

## What the main session did

It recorded four findings and the verdict:

```bash
ux finding enroll --severity critical --nodes SCR-enroll-t4mx --evidence "full, all widths: only the words This course is full, so a parent has no way on" --recommendation "Show the next course with a free place, and the waiting list"
ux evidence enroll ux-critique --verdict fail --by ux-reviewer:<agent-id>
```

It took the date from the number of lessons, wrote the state `full` anew, made new pictures of every state and started a new
agent. That one got the four findings, what had changed, and "`sending` at 1280 was not checked".
