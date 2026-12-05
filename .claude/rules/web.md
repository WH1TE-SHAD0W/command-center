---
paths:
  - "web/src/**"
---

# Frontend guardrails (Astro server, Svelte islands)

The interface is in English and used by one owner, on a laptop and sometimes on a phone. The look is
set by the theme layer (`docs/specs/theme.md`, ADR 0016).

1. **Minimal JavaScript:** prefer static Astro markup; Svelte islands only for interaction.
2. **Render user content as text**: Svelte's or Astro's escaping, `textContent`. Never `{@html}`,
   `set:html`, `innerHTML` or `insertAdjacentHTML` with user data.
3. **Accessibility:** every input has a visible label or `aria-label`; buttons have descriptive
   text; visible focus styles; keyboard-operable; colour contrast ≥ 4.5:1; base font ≥ 16px; errors
   announced in text, not colour alone; no `prompt()`, `alert()` or `confirm()`. The one exception:
   `window.confirm()` is allowed only where a spec requirement asks for the native confirm dialog,
   and the code comment at the call must cite that requirement ID (KIT-019 AC2 today).
4. **No third-party requests**: no external fonts, CDNs, analytics or embeds. Self-host any asset.
5. **Frontend validation mirrors the API** (the limits in the module's spec) but is never the only
   check.
6. **The browser talks only to the Astro worker.** It reaches the API only over the service binding,
   through relative `/api/...` URLs; never call the API worker, D1 or R2 directly.
