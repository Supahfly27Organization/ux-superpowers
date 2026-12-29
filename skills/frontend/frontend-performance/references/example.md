# Example: the tour page of a hiking club

The club writes: "The page of a tour takes forever to open, and the page with the huts is slow too." React with Vite. The numbers here
are made up to show the form of a report.

## The limits

Nobody in the club has decided any. So the general ones hold: the largest text or image after 2.5 seconds, the reaction to a click after 200
milliseconds. The members plan their tours on phones, so everything was measured twice, the second time with a processor slowed
to a quarter and a slow network.

## The measurement

`node tools/measure.mjs http://localhost:4173`. It opens each page seven times with an empty cache and reads LCP. For a click it reads the
longest `duration` of its `event` entries (`PerformanceObserver` with `durationThreshold: 16`), and then waits until the new content is
there. Production build, Chromium, laptop with 8 cores, the club's 140 tours, nothing else running.

| Action | Limit | Before: median, slowest | After: median, slowest |
|---|---|---|---|
| Open a tour, laptop | 2.5 s | 1.9 s, 2.2 s | 0.7 s, 0.8 s |
| Open a tour, slowed | 2.5 s | 7.4 s, 8.1 s | 2.1 s, 2.4 s |
| Change the day, slowed: the page reacts | 200 ms | 620 ms, 700 ms | 80 ms, 110 ms |
| Change the day, slowed: all stages are there | none | 640 ms, 720 ms | 480 ms, 560 ms |
| Open the huts, slowed | 2.5 s | 1.2 s, 1.3 s | not changed |
| Filter the huts, slowed: the page reacts | 200 ms | 40 ms, 60 ms | not changed |
| Filter the huts, slowed: the list is there | none | 40 ms, 60 ms | not changed |

## The cause

The recording of a slowed start showed three parts, one after the other: 3.8 seconds for a library that draws the height
profile, then the tour, then the weather, which waited for the tour although it needs only the date from the address.

## The changes

| Change | Opening, slowed, after it |
|---|---|
| The height profile is loaded when the text is there. Its place is kept free, so nothing jumps | 3.3 s |
| Tour and weather are asked for at the same time | 2.1 s |
| `memo` for the header | 2.1 s, so it was taken back |

| Change | Changing the day, slowed: reaction, finished |
|---|---|
| The times of all stages are computed once, not for each stage | 470 ms, 480 ms |
| The chosen day is marked first, and the stages follow, pale until they are new | 80 ms, 480 ms |

The last change makes nothing quicker: the page only answers at once. Then the limits were kept, no needless work was left, and the work ended.
A smaller library for the profile would save more. It would also look different, and nobody needs it now.

## What the page did before, and does now

| | Before | After |
|---|---|---|
| Tab order | days, stages, profile, print | the same. First the profile came last: it now has its place from the start |
| Focus after the profile arrives | – | stays where it was |
| Accessibility tree | 1 heading, 6 list items, 1 image with a name | the same, once the profile is there |
| Search for the last stage | found | found |
| Copying all | 6 stages with their times | the same |
| Printing | 2 pages with the profile | **the profile was missing** when printing came before it was loaded. Printing now waits for it. New test |
| Picture at 360 and 1280 pixels | | no difference |

## The report

> A tour now opens in 2.1 instead of 7.4 seconds on a slowed computer, and the general limit is 2.5. Nobody in the club has decided a limit: please
> say if you want another one. After a click on a day the page answers in 0.08 instead of 0.6 seconds. The stages follow after 0.5.
>
> The page with the huts is fast, 1.2 seconds, and I changed nothing there. Perhaps it felt slow because the way to it leads through a tour.
>
> Not measured: real phones, Safari and Firefox, and the network in the mountains. `tools/measure.mjs` repeats the measurement.
