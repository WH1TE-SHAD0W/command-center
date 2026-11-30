<script lang="ts">
  // A ring of tick marks with an arc for the share done (0 to 1).
  let { value, label }: { value: number; label: string } = $props();
  const share = $derived(Math.min(1, Math.max(0, value)));
</script>

<svg viewBox="0 0 100 100" role="img" aria-label={label}>
  <circle class="ticks" cx="50" cy="50" r="46" pathLength="120" />
  <circle class="arc" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="{share * 100} 100" />
</svg>

<style>
  svg {
    width: 96px;
    height: 96px;
    transform: rotate(-90deg);
  }
  circle {
    fill: none;
  }
  .ticks {
    stroke: var(--line);
    stroke-width: 4;
    stroke-dasharray: 0.4 1.6;
  }
  .arc {
    stroke: var(--cyan);
    stroke-width: 2;
  }
</style>
