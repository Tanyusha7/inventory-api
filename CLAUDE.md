# inventory-api

## Agent skills

### Issue tracker

Issues are local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

A feature is finished when every ticket in its `issues/` folder has the status `done` or `wontfix`. For a finished feature, take the current behavior from the code, tests, `README.md` and `docs/adr/`. Do not read its `spec.md` unless I ask: it is history and may be out of date.

Archived features live in `.scratch/archive/<feature>/`. Keep them as they are: describe any later change to their behavior in the spec of a new feature.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `/implement`, a ticket waits for my review. Keep it open.

Close a ticket only when I say its review passed. Then, in order:

1. Commit all uncommitted changes that belong to the ticket. Stage only the ticket's files.
2. Close the ticket in the tracker:
   - Local markdown: set `Status: done` in the ticket file. If the feature is now finished, also set the `Status:` line of its `spec.md` to `done` and move its whole folder to `.scratch/archive/` with `git mv`. Commit these changes, then push.
   - GitHub Issues: push, then close the issue.

When I decide that a local markdown ticket is `wontfix`, follow step 2 with the status `wontfix` instead of `done`. The `spec.md` of a finished feature still gets `done`.

Write commit messages in English, as Conventional Commits. End the subject with the ticket reference: `(01-register)` for a markdown ticket (its file name without `.md`), `(#12)` for a GitHub issue. Example: `feat: add user registration (01-register)`.
