<script lang="ts">
  // One Routines summary card (HAB-020). The words come from the page, which takes them from the theme.
  // A card with no figure shows its empty state instead (HAB-020 AC3).
  let {
    label,
    value,
    unit,
    versus,
    empty,
  }: {
    label: string;
    value: string | null;
    unit?: string;
    versus: string | null;
    empty: string;
  } = $props();
</script>

<section class="card" data-state={value === null ? "empty" : "ok"}>
  <h3>{label}</h3>
  {#if value === null}
    <p class="empty">{empty}</p>
  {:else}
    <p class="figure">{value}{#if unit}<span class="unit"> {unit}</span>{/if}</p>
    {#if versus}<p class="versus">{versus}</p>{/if}
  {/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  h3 {
    margin: 0;
    font: 400 11px var(--mono);
    letter-spacing: 0.15em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .figure {
    margin: 0;
    font: 300 24px var(--display);
    color: var(--cyan);
  }
  .unit {
    font: 400 12px var(--mono);
    color: var(--muted);
  }
  .versus,
  .empty {
    margin: 0;
    font: 400 11px var(--mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .versus {
    color: var(--ok);
  }
</style>
