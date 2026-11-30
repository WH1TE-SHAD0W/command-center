<script lang="ts">
  import type { Snippet } from "svelte";
  // A glass panel with corner ticks. Colours come from the theme's variables.
  let { children }: { children: Snippet } = $props();
</script>

<section class="panel">
  <span class="tick tl"></span><span class="tick tr"></span>
  <span class="tick bl"></span><span class="tick br"></span>
  {@render children()}
</section>

<style>
  .panel {
    position: relative;
    padding: 24px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
  }
  .tick {
    position: absolute;
    width: 8px;
    height: 8px;
    border: 0 solid var(--cyan-bright);
    pointer-events: none;
  }
  .tl { top: -1px; left: -1px; border-top-width: 2px; border-left-width: 2px; }
  .tr { top: -1px; right: -1px; border-top-width: 2px; border-right-width: 2px; }
  .bl { bottom: -1px; left: -1px; border-bottom-width: 2px; border-left-width: 2px; }
  .br { bottom: -1px; right: -1px; border-bottom-width: 2px; border-right-width: 2px; }
</style>
