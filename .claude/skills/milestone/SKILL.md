---
name: milestone
description: Run one Pulse Performance milestone end to end through the SDLC gates (plan, approve, implement, verify, review, privacy check, handoff, commit/PR on approval). Use when the owner says "/milestone NN" or asks to start or continue a milestone.
---

Milestone requested: $ARGUMENTS

Follow these phases in order. Explain in Brazilian Portuguese; code, commits and docs in English. Stop at every STOP point and wait for the owner.

## 0. Model check
- Look up milestone $ARGUMENTS in the "Model guide" table of steps.md. If the current session model differs from the recommended one, tell the owner which model to select with `/model` and why, then wait. Do not proceed on a weaker model than recommended without the owner's OK.
- For docs-only changes, skip the `code-reviewer` step to save tokens.

## 1. Plan (Requirements + Design)
- Delegate to the `milestone-planner` subagent for milestone $ARGUMENTS.
- Present its plan to the owner.
- STOP: wait for explicit approval of the plan (owner may edit scope).

## 2. Branch
- Ensure the working tree is clean. `git switch main`, `git pull --ff-only`, then `git switch -c <type>/<NN>-<short-name>` (e.g. `feat/02-mock-dashboard`). Milestone 00 works on `main` directly.

## 3. Implement
- Work only on the approved tasks. Small steps; run tests as you go.
- Ask before installing dependencies, touching native config, or anything outside the plan.

## 4. Verify (Testing)
- Delegate to `qa-verifier`. Fix every NOT MET item that is in scope, then re-run it until gates pass or a blocker is documented.

## 5. Review
- Delegate to `code-reviewer`. Fix Critical and Important findings; list Minor ones for the owner.

## 6. Privacy gate
- Delegate to `privacy-guard`. Any BLOCK must be resolved before staging.

## 7. Handoff
- Update `steps.md`: tick only items with real evidence; add evidence notes.
- Fill in the "Milestone handoff template" from steps.md, including items that NEED OWNER (hardware/phone checks) with exact steps.
- STOP: wait for the owner to confirm manual checks and approve the commit.

## 8. Commit and PR (only after approval)
- Stage explicit paths (never `git add .`), show `git diff --cached --stat`, commit with the conventional message from steps.md.
- `git push -u origin <branch>`, then `gh pr create` with the handoff as the body.
- Report the PR URL and CI status (`gh pr checks`). Do not merge; the owner merges after CI passes.
- Never claim a commit, push or PR happened unless the command succeeded.
