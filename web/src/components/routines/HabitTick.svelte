<script lang="ts">
  // One habit's tick control (HAB-015 AC1). A yes/no habit has one button that ticks or unticks it.
  // A counted habit has one button that adds a count and one that removes it. The browser sends only
  // the action; the server sends the value (web/src/pages/routines/[id]/[action].ts). The labels come
  // from the theme, computed by the page.
  let {
    habitId,
    counted,
    done,
    count,
    labels,
  }: {
    habitId: number;
    counted: boolean;
    done: boolean;
    count: number;
    labels: {
      tick: string;
      untick: string;
      increase: string;
      decrease: string;
      increaseSymbol: string;
      decreaseSymbol: string;
      failed: string;
    };
  } = $props();

  let busy = $state(false);
  let failed = $state(false);

  // The page reloads once the tick is stored, so the day's totals and the due flags are read again.
  async function send(action: "tick" | "untick") {
    busy = true;
    failed = false;
    let sent = false;
    try {
      const res = await fetch(`/routines/${habitId}/${action}`, { method: "POST" });
      sent = res.ok;
    } catch {
      sent = false;
    }
    busy = false;
    if (sent) location.reload();
    else failed = true;
  }
</script>

<div class="tick">
  {#if counted}
    <button type="button" class="step" aria-label={labels.decrease} disabled={busy || count <= 0} onclick={() => send("untick")}>{labels.decreaseSymbol}</button>
    <button type="button" class="step" aria-label={labels.increase} disabled={busy} onclick={() => send("tick")}>{labels.increaseSymbol}</button>
  {:else}
    <button type="button" class="toggle" disabled={busy} onclick={() => send(done ? "untick" : "tick")}>{done ? labels.untick : labels.tick}</button>
  {/if}
  {#if failed}
    <p role="alert">{labels.failed}</p>
  {/if}
</div>

<style>
  .tick {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  button {
    min-width: 44px;
    min-height: 44px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: transparent;
    color: var(--cyan);
    font-family: var(--mono);
    font-size: 14px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .toggle {
    padding: 8px 16px;
  }
  .step {
    width: 44px;
    font-size: 18px;
  }
  button:focus-visible {
    outline: 2px solid var(--cyan-bright);
    outline-offset: 2px;
  }
  button:disabled {
    opacity: 0.5;
    cursor: wait;
  }
  p {
    flex-basis: 100%;
    margin: 0;
    text-align: right;
    color: var(--error);
    font-size: 16px;
  }
</style>
