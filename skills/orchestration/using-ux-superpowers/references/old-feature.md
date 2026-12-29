# The old feature of a redesign

Open this when a redesign has a folder of its own and its screens belong to an older feature. The old feature claims their code by its
contract and its `sources`, and its checks no longer hold once that code changes. In `block`, `ux check` then refuses the redesign.

What the redesign keeps, such as requirements, texts, components and criteria, it copies into its own files, each with an ID of its own:
an ID belongs to one feature. The tags of the tests change with them.

Hand the code over after the handoff of the redesign has passed and before the code. Only a passed handoff takes code over, and only the files that its
`PCMP` nodes list. `<old>` is the old feature, `<audit>` the audit that the redesign started with. If there is none, create one
when a finding needs it.

## Some of its screens stay

Change these in the folder of the old feature:

1. `handoff.json`: take the files that the redesign lists out of the `PCMP` nodes, and remove a node that has none left. Remove the `AC` nodes
   of the redesigned screens. Their tests go with the old code, or get the tags of the new criteria.
2. `feature.json`: let `sources` match only the code that stays.
3. `requirements.json`: a requirement that has no `AC` left gets `"outOfScope": true`. Then the person signs `structure` of the old
   feature again.
4. An agent signs its `handoff` again, unless `config.json` names a person for that.
5. When the redesign is verified, run the checks of the old feature again. `ux status <old>` names them.

A critical finding about a redesigned screen keeps the old `design` and `handoff` open until the new code has solved it and somebody records it
as `fixed`. That does not hold up the redesign.

## Nothing of it is left

Its folder holds what a person signed, and what is still wrong. No gate notices when that is lost. So delete it only like this:

1. **No screen is left:** the redesign replaces or drops each one.
2. **No code is left without an owner:** each of its files, by its contract and by its `sources`, is in a `PCMP` node of the redesign or belongs to
   another feature too. Delete only what nothing uses any more: wide `sources` such as `src/**` also match files of other features and files that all
   share. Name to the person the files that stay and belong to no feature afterwards. Nothing reports them.
3. **No open finding is lost:** `ux status <old>` lists them. Record each one that is still true in the audit: `ux finding <audit>`, for the `SCR` node of that
   screen, with the severity, evidence and recommendation it has. If the audit has no such node, add it first. It is recorded there as `fixed`
   once the redesign has solved it. If the new design does not solve a critical one, record that in the redesign instead: only there it stops
   the code.
4. **Commit** the folder as it is, so that git keeps the signatures.
5. **Ask the person,** with the name of the feature, what they signed in it, which findings moved, and which you left out as no longer true.
   Without a yes the folder stays: take all files out of its contract and its `sources`. Its checkpoints are open then, which holds up
   nothing.
6. `git rm -r docs/ux-superpowers/features/<old>`. It refuses files with changes that are not committed: do not force it. If files are
   still there afterwards, git does not know them. Show them to the person before anybody deletes them.

`ux check` then says that the feature is retired. That is only a warning.
