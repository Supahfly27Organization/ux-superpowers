# Taking over a PRD, stories or another document

Open this when somebody has already written down what they want: a PRD, user stories, a ticket, slides, a concept.

## Find it and list it

Product Superpowers keeps its files in `docs/product-superpowers/`: `discovery/`, `prds/` and `stories/`. Read all that belong to
the feature, not only the one that was named. A document from outside the project is copied into it first, as text. If you cannot
read it, ask for its text.

The document stays as it is. List it in `feature.json` with the kind `requirements`, and put its ID into the `deps` of each `REQ` that
comes from it. Then a later change of the document shows which requirements to look at again.

## What becomes of each part

| In the document | In the brief and the requirements |
|---|---|
| "Approved", "signed off", "design can start" | Nothing. It is about their document. Ours needs its own signature, so say this in your answer |
| Goal, desired outcome, North Star | Goal. Compare several goals with each other first, see below |
| Problem, jobs to be done | Problem. Link to it, and add only what it lacks |
| Quote of a customer in a press release | Nothing. It was made up before the product existed |
| Persona with a name | The role and the situation. What nobody has observed is an assumption |
| Discovery, research findings | A source for `research.md` with the class `[supplied]`, unless the data itself is there |
| Metric with baseline, target and date | Success. An estimated baseline stays "estimated". A missing one is counted before the start |
| Feature, "what it does" | One `REQ` for each ability, without its words about the interface |
| Epic and story | The epic gives the `REQ`, each story a `US`. "Must have" is `must`, "should have" is `should`, "could have" is in the row "Out of scope" |
| Acceptance criteria, edge cases | Nothing yet. They stay in the document, as input for the states (`ux-blueprint`) and the criteria (`ux-handoff`) |
| A named button, page or layout | A proposal, not a requirement. Keep the ability behind it |
| Out of scope, "could have", "won't have", later version | A `REQ` with `"outOfScope": true`, and its reason under Scope |
| Assumptions, open questions | Assumptions. Ask the ones that change the audience or the scope |

## Look for contradictions first

Put every goal, metric, rule and "not in this version" next to each other. For each pair, think of one person in one situation:
can both be kept? Look at answers to frequent questions too, because rules hide there.

> "Guests change their booking at any time" and "The kitchen orders three days ahead". A guest who changes the number of people
> the evening before breaks one of the two.

A contradiction is a decision that somebody has not made yet. It is not yours, also when one side looks more sensible, when the
document is approved, or when a rule in the middle seems to please both. So:

1. Quote both sides with their place, and the situation in which they collide. Name roles in it, not a made-up person.
2. Give the ways out, each with what it costs and for whom. You may say which one you would choose, as an opinion.
3. Put it under a heading `## To decide` at the top of `brief.md`. Leave the Goal open if it depends on the answer.
4. Write no `REQ` that holds only with one of the answers. Name in the brief which ones wait.
5. Ask in your answer, first of all. Request no signature, and do not go on to the screens, until it is decided.

When the person has decided, write the decision into the brief with their role and the date, and tell them which sentence of the
document is no longer true. Do not change that document yourself.
