<script lang="ts">
  import { archiveWithConfirm } from "../../lib/archive";

  // Archives or unarchives the dish (KIT-019 AC1). Photos are added only through Hermes, so there is
  // no upload here. The labels come from the theme, computed by the page.
  // window.confirm is required by KIT-019 AC2: an owner-approved exception to .claude/rules/web.md rule 3.
  let {
    recipeId,
    archived,
    labels,
  }: {
    recipeId: string;
    archived: boolean;
    labels: { archive: string; unarchive: string; confirm: string; failed: string };
  } = $props();

  let busy = $state(false);
  let failed = $state(false);

  async function act() {
    busy = true;
    failed = false;
    const outcome = await archiveWithConfirm(
      !archived,
      () => window.confirm(labels.confirm),
      async () => {
        try {
          const res = await fetch(
            `/kitchen/${encodeURIComponent(recipeId)}/${archived ? "unarchive" : "archive"}`,
            { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
          );
          return res.ok;
        } catch {
          return false;
        }
      },
    );
    busy = false;
    if (outcome === "sent") location.reload();
    if (outcome === "failed") failed = true;
  }
</script>

<div class="archive">
  <button type="button" onclick={act} disabled={busy}>
    {archived ? labels.unarchive : labels.archive}
  </button>
  {#if failed}
    <p role="alert">{labels.failed}</p>
  {/if}
</div>

<style>
  .archive {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  button {
    min-height: 44px;
    padding: 8px 20px;
    border: 1px solid var(--cyan-bright);
    border-radius: 999px;
    background: transparent;
    color: var(--cyan);
    font-family: var(--mono);
    font-size: 16px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--cyan-bright);
    outline-offset: 2px;
  }
  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  p {
    margin: 0;
    color: var(--error);
    font-size: 16px;
  }
</style>
