<script lang="ts">
  // The line from the ship's intelligence. Hidden until something writes one; none is written for now
  // (THM-005 AC3).
  let { text }: { text?: string } = $props();
</script>

{#if text}
  <p><span aria-hidden="true"></span>{text}</p>
{/if}

<style>
  p {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 24px;
    padding: 6px 20px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--panel);
  }
  span {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--gold);
  }
</style>
