<script lang="ts">
  let { value, max, label }: { value: number; max: number; label: string } = $props();
</script>

<progress {value} {max} aria-label={label}></progress>

<style>
  progress {
    appearance: none;
    width: 100%;
    height: 4px;
    border: 0;
    background: var(--border);
  }
  progress::-webkit-progress-bar { background: var(--border); }
  progress::-webkit-progress-value { background: var(--cyan); }
  progress::-moz-progress-bar { background: var(--cyan); }
</style>
