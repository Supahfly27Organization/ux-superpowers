# With Superpowers and Product Superpowers

Open this when one of the two is installed. Each says that it comes first. This is the order:

| Part | Who leads | Ends with |
|---|---|---|
| What to build, and why | Product Superpowers: `product-discovery`, `writing-prd`, `user-story-writing` | Approved stories |
| What people see and do | This plugin, by the playbook | `handoff` passed |
| How it is built | `superpowers:brainstorming`, then `superpowers:writing-plans` and its way to carry out the plan | The final review of Superpowers |
| Does it do what was signed? | This plugin: the rows after the code | `verified` passed |

## Before the design

- **Stories or a PRD are approved:** ask for none of it again and run no discovery. `ux-brief` takes them over.
- **Nothing is written, and it is a new product:** Product Superpowers goes first, if it is installed. Offer `ux init` when its stories are
  approved.
- **Nothing is written, and it is a feature:** start with `ux-brief`, without a discovery, unless the person asks for one.
- What the person has answered in one framework, no other asks again.

`product-superpowers:design-handoff` is not used: `ux-handoff` does its work.

## After the handoff

Give `superpowers:brainstorming` the files `handoff.md` and `brief.md`, which says why. Then:

- **Decided** is everything that was signed: screens, states, texts, look and scope. Offer no other way for it, and no mockups.
- **To settle** is only what `handoff.md` names as open for the build. The person says yes once, to that. If nothing is open, write the
  short design document and go on to the plan.
- **A gap in what people see or can do** goes back to `prototype-design` before the design document is written.

The empty app of a new product is the first task of the plan. The person approves what is installed.

## The plan and the build

- Commit `docs/ux-superpowers/` before the plan starts. Superpowers can work in a new worktree, and what is not committed is missing there,
  also the handoff and the approvals.
- Each UI task names the feature and its `AC` and `PCMP` IDs, repeats the criteria, and goes to `ux-superpowers:frontend-developer`. Tell
  it to commit, or it does not.
- Superpowers decides small gaps by itself while a plan runs. What people see or can do is never one of them: stop that task and ask.
- The reviews of Superpowers come first, with all their fixes, because a later change of the code makes our results out of date. Then come the
  rows of the playbook after the code, from the tests, in a small feature from the review of the code, to `ux-verification`, and before
  `superpowers:finishing-a-development-branch`, which offers to merge.
