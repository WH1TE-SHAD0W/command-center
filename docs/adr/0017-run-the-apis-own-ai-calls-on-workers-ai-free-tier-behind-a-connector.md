# 0017. The API's own AI calls run on Workers AI, within the free tier, behind a connector

- **Status:** Accepted
- **Date:** 2026-11-30
- **Source:** Owner's decisions on 2026-11-30; PLT-016 (`docs/specs/platform.md`); `context.md` §6
  ("Cheap to run")

## Context
Some work, such as embedding ideas (IDA-012), can run inside the API without a round trip through
Hermes. The API needs a rule for which models it calls, what that may cost and how the code reaches
them. Workers AI gives 10,000 neurons a day at no charge, reset at 00:00 UTC. On the Workers Free
plan, calls beyond that fail.

## Decision
Every AI model call the API worker makes itself goes to Cloudflare Workers AI, stays within the
free daily allocation, and goes through a connector (ADR 0011 rule 6). Services depend on the
connector's interface, never on the AI binding, and tests use a fake. Hermes keeps its own models.

## Consequences
- Easy: no API keys and no second AI provider. The provider can be swapped in one place.
- Hard: the choice of models is limited to the Workers AI catalogue, and some of it needs a paid
  plan. The allocation caps how much can run in a day, and AI features have to cope with calls that
  fail. What an action then does, and which data may be sent to a model, are not decided here.
- The AI binding in `api/wrangler.jsonc` is added by its own issue, not by this record.
- Calling another provider, or paying for usage, needs a new ADR that supersedes this one.

## Verification
No test result was provided. Nothing is built yet.

## Alternatives considered
- **An external AI API:** needs a stored key, sends data outside Cloudflare and is not covered by
  the free allocation.
- **Paid Workers AI usage:** the owner chose the free tier only.
- **Calling the binding straight from services:** ties every module to one provider and leaves
  tests with no clean place for a fake.
- **Leaving all model work to Hermes:** every background step would need a round trip through a
  host on the LAN.
