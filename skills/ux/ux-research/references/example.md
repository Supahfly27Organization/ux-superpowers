# Example: why do people miss the start of a tour?

A hiking club puts its tours on a website. Before a redesign of the tour page, the leader of the club asks: "Why do people turn up at
the wrong time or place?" There is one file, `feedback/emails.md`, with nine emails to the tour leaders.

## The notes before any group

| Email | From | Difficulties |
|---|---|---|
| 1 | A | Went to the wrong car park |
| 2 | B | Did not know that the start was moved |
| 3 | C | Wrong car park; asks if dogs are allowed |
| 4 | D | None: thanks for the photos |
| 5 | A | Wrong car park again, on another tour: "There are two car parks with that name" |
| 6 | E | Start was moved, found out at the station |
| 7 | F | None: wants to lead a tour |
| 8 | G | None of their own. Tour leader: "half the group is always late because of the car park" |
| 9 | H | Asks if dogs are allowed |

These notes stay out of the project. They are how the counts below came about: the car park is in three emails from two people,
because A wrote twice. Email 8 is about others, so it is a finding of its own.

## `research.md`

```md
# Tour page: research

## Question

Why do people miss the start of a tour? The club decides with the answer what the tour page has to show first.

## Findings

6 of the 9 emails name a difficulty or a question of the writer. Email 3 is in two groups. Emails 4 and 7 name none, and email 8 speaks
about others.

- [observed] 3 of 9 emails, from 2 people, are from somebody who went to the wrong car park. One of them did so on two tours:
  "There are two car parks with that name" (source: feedback/emails.md, emails 1, 3 and 5)
- [observed] 2 of 9 emails, from 2 people, are from somebody who did not know that the start had been moved. One of them found out at the
  station (source: feedback/emails.md, emails 2 and 6)
- [observed] 2 of 9 emails, from 2 people, ask if dogs are allowed (source: feedback/emails.md, emails 3 and 9)
- [supplied] A tour leader says that half the group is late because of the car park (source: feedback/emails.md, email 8)
- [supplied] The tour page gives the place as the name of the car park (source: README.md)
- [assumed] People look up the place on the morning of the tour, on their phone

## Not known

| Question | Smallest thing that would answer it | Who |
|---|---|---|
| How many people miss a start? | Tour leaders note it for each tour, for one month | Tour leaders |
| When and on what do people look up the place? | Ask five people at the next start: "Show me how you found this place" | Whoever leads the tour |
| Did the people in emails 2 and 6 get a message about the move? | Look into the mail program of the club | The office |

## Data

9 emails from 8 people, March to May. People who missed a tour and did not write are not in it.
```

Why it is good: every count can be repeated, the claim of the tour leader did not become "half of all people", and nothing says that the
page needs a map, because that is a solution.

## The same question without the emails

Findings then holds only this, and it is enough:

```md
## Findings

- [supplied] The leader of the club says that people turn up at the wrong time or place
  (source: docs/ux-superpowers/features/tour/sources/call-with-leader.md)
- [supplied] The tour page gives the place as the name of the car park (source: README.md)
```

"People probably overlook the start time" is not in it. Nobody said so, and the next reader would design for it. The table under "Not
known" grows instead, and the answer to the person asks for the emails to the tour leaders of the last three months. What the leader
said in the chat was saved as a file first, so that the finding has a source.
