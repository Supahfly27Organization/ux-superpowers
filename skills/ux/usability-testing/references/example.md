# Example: a place in the swimming course

A prototype with which parents enroll a child in a swimming course. The pool asks: "Can parents do it alone on the evening when it opens, or do
we need more people on the phone?"

## The plan, `plan-1.md`

**What we want to know:** do parents find the right course, do they know at the end whether they have a place, and what do they do when it is
full?

**Whom:** five parents with a child between four and eight. At least two who have never had a child in a course here, and one who reads
with large letters. Nobody who works at the pool.

| | What is said | Starts on | Done when |
|---|---|---|---|
| task 1 | "Your daughter is six. Last summer she crossed the small pool once on her own. On Mondays you have time from four. Get her something for the autumn." | default | They stand on `success` and name the day and the time |
| task 2 | "It is five past eight. Your neighbor said that Wednesday would suit both of you. Try that." | full | They say that there is no place, and what they do instead |
| task 3 | "Your boss has just moved your shift, so Mondays are over." | success | The place is given back, and they can say so |

Task 1 was first "Enroll your daughter in the course S2 on Monday." "Enroll" and "S2" stand on the screen, and S2 is what they have to find
out.

**Opening:** "We are testing the page, not you. Say aloud what you look for and what you think. You can stop at any time. I write down what
happens, without your name."

**While they work:** wait. After half a minute of silence: "What are you looking for right now?" After three minutes help, and note it.

**Names:** the list of names and the consent stay with the head of the pool, in the office. They are deleted when the report is done.

**Notes,** one sheet for each person, with a number at the top:

| Task | Done / with help / not done | Seconds | Did and said | Guess |
|---|---|---|---|---|
| | | | | |

## The walkthrough, `simulated-1.json`

What `ux-reviewer` returned, stored by the main session. Three of the twelve steps:

```json
{
  "schema": "ux/usability@1",
  "kind": "simulated",
  "feature": "enroll",
  "at": "2026-11-12T09:30:00Z",
  "looked": "prototype/enroll.html, pictures of all six states",
  "tasks": [
    { "id": "task 1", "scenario": "Your daughter is six. Last summer she crossed the small pool once on her own. On Mondays you have time from four. Get her something for the autumn.", "done": "They stand on success and name the day and the time" }
  ],
  "results": [
    { "task": "task 1", "step": "Finds the courses for this child", "seen": "Problem: the list says S1, S2, S3. A newcomer cannot tell which one fits a child who swims a few meters", "nodes": ["COPY-enroll-w5qa"] },
    { "task": "task 1", "step": "Chooses Monday at four", "seen": "Works: day and time are the largest words of each row" },
    { "task": "task 1", "step": "Knows that it worked", "seen": "Problem: the page says \"Request received\". A newcomer may think that the pool still has to answer", "nodes": ["SCR-enroll-t4mx"] }
  ]
}
```

To the person: "This is a simulated walkthrough: I went through the screens as a newcomer would, and nobody took part. Two things should be
corrected before you invite people, or all five will stumble over the same words."

## The test, `real-1.json`

The head of the pool sat with the parents and sent a table. The main session took out two first names. In part:

```json
{
  "schema": "ux/usability@1",
  "kind": "real",
  "feature": "enroll",
  "at": "2026-11-21T16:00:00Z",
  "looked": "prototype/enroll.html after the corrections of 14 November",
  "source": "Table of the person who led the test at the pool on 21 November",
  "tasks": [
    { "id": "task 2", "scenario": "It is five past eight. Your neighbor said that Wednesday would suit both of you. Try that." }
  ],
  "results": [
    { "person": "person 1", "task": "task 2", "outcome": "done", "seconds": 55, "seen": "Read \"full\", took the waiting list" },
    { "person": "person 2", "task": "task 2", "outcome": "done-with-help", "seen": "Reloaded the page four times. \"Maybe one becomes free.\"" }
  ]
}
```

Person 2 has no seconds, because nobody measured them. To the person: "With five parents: three knew at once what to do about a full
course, two reloaded the page again and again. That is no percentage, but it is a reason to say there how the waiting list works."
