<script lang="ts">
  let { title, suffix }: { title: string; suffix?: string } = $props();
</script>

<h2>{title}{#if suffix}<span> // {suffix}</span>{/if}</h2>

<style>
  h2 {
    margin: 0 0 16px;
    font: 400 11px var(--mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--cyan);
  }
  span {
    color: var(--muted);
  }
</style>
