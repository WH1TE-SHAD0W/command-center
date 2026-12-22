---
name: pr-verify
description: "Final gate for an opened PR: verify GitHub PR facts, template, linked issues, diff scope, privacy, and CI checks, then post one verification comment. Used by pr-reviewer."
---

# PR Verify — GitHub PR verification checklist

Resolve `owner/repo` from `git remote get-url origin` and pass `--repo owner/repo` to every `gh` call.

## Checks
1. **PR facts:** `gh pr view N --repo owner/repo --json title,body,baseRefName,headRefName,state,isDraft,files,commits,url`:
   open, not a draft, base `main`, head is the issue branch (`<type>/<N>-<slug>`).
2. **Template** (`.agents/skills/git-pr-summary/template.md`): Problem, Approach, Tests, Risk,
   Exclusions, Questions and Lessons in that order; a `Closes #N` line for each delivered issue (or
   `Refs #N` on a `docs/<N>-…` branch whose issue stays open); Tests has one line per cited
   requirement ID and the exact test summary line.
3. **Linked issues:** `gh issue view N --repo owner/repo --json title,state` for each `Closes #N`.
4. **Diff:** `gh pr diff N --repo owner/repo --name-only` matches the description; no secrets,
   `.env` or `.dev.vars` files, `*.sqlite`, `.wrangler/` or unrelated files; no change to
   `wrangler.jsonc` bindings or IDs the issue does not ask for.
5. **Privacy:** title, body and commit messages hold no personal data (reflections, habits, meals,
   travel); synthetic examples only.
6. **CI:** `gh pr checks N --repo owner/repo`: report passing, failing, pending or "no checks"
   as-is; never poll in a loop.

## Comment (exactly one, via temp file)
Write to a file in the system temp dir, then run `gh pr comment N --repo owner/repo --body-file <file>`:
```markdown
## PR verification: READY TO MERGE | NEEDS CHANGES

- Template and `Closes #…`: ok | <problem>
- Tests: <summary line>
- Diff: <n> files, scope ok | <problem>
- CI: <passing / failing / pending / no checks>
- Code review: <reviewer recommendation>

<at most 3 bullets of findings, most severe first>
```
`NEEDS CHANGES` if any check fails or the code review was not `APPROVE` / `APPROVE WITH NITS`.
Never approve, request changes, merge, close or edit the PR.
