---
name: pii-sanitizer
description: "Privacy rules and the standard TypeScript redaction helper for command-center: keep personal data (reflections, habits, meals, travel) out of logs, errors and third parties; redact emails and phone numbers from any free text that must be logged; synthetic data in tests. Use when writing logging, error handling, validation of free-text input, or test fixtures."
---

# Skill: PII sanitizer (`pii-sanitizer`)

The repository is public, and the data in the app is one person's life: habits, check-in
reflections, meals and travel (the privacy and security rules in `AGENTS.md`; `context.md` §6).

## Rules
1. **Never log** reflections, habit names, recipe contents, locations or session and OAuth tokens.
   Log ids and outcomes instead: `recipe.created id=42`.
2. **Errors are generic** to the client (`{ "error": "invalid input" }`); never echo the input back
   in an error message.
3. If free text *must* reach a log, pass it through `redact()` first.
4. **No third parties:** no external fonts, CDNs, analytics or error trackers in `web/`; no outbound
   calls with the owner's content from `api/`, except to a connector an ADR approves (for example
   ADR 0017).
5. **Tests, fixtures, docs, issues, PRs and commits use synthetic data**: invented dishes such as
   "Synthetic Stew", hosts under `example.test`, addresses at `example.org`. Never the owner's real
   entries.

## Standard helper — `api/src/redact.ts` (create on first use)

```ts
const EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;

/** Mask personal identifiers in free text before it is logged. */
export function redact(input: string): string {
  return input.replace(EMAIL, "[redacted-email]").replace(PHONE, "[redacted-phone]");
}
```

The helper must stay runtime-neutral (no `node:*` imports) so it works inside workerd. Cover it with
tests: an email, a phone number with spaces, text with diacritics left intact.
