<script lang="ts">
  import type { Snippet } from "svelte";
  // One module's node around the Bridge's centre (THM-005 AC1). It opens the module's page when there is
  // one, and it stays empty until the module's widget lands: the widget is passed as the children.
  // An optional count is shown in the circle (THM-005 AC5); the link's name then carries it with the module's name.
  let {
    label,
    href,
    x,
    y,
    count,
    children,
  }: {
    label: string;
    href?: string;
    x: number;
    y: number;
    count?: { value: string; label: string };
    children?: Snippet;
  } = $props();
  const accessibleName = $derived(count ? `${label}, ${count.label}` : undefined);
</script>

{#snippet content()}
  <span class="disc">{#if count}<span class="count" data-role="count">{count.value}</span>{/if}{#if children}{@render children()}{/if}</span>
  <span class="name">{label}</span>
{/snippet}

<div class="node" data-state={children ? "ok" : "empty"} style="left: {x}%; top: {y}%;">
  {#if href}
    <a class="link" {href} aria-label={accessibleName}>{@render content()}</a>
  {:else}
    <span class="link">{@render content()}</span>
  {/if}
</div>

<style>
  .node {
    position: absolute;
    transform: translate(-50%, -50%);
    display: flex;
  }
  .link {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    color: inherit;
    text-decoration: none;
  }
  .disc {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--bg);
    font: 400 12px var(--mono);
    color: var(--cyan);
  }
  .name {
    font: 400 12px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
    white-space: nowrap;
  }
  a.link:hover .disc {
    border-color: var(--cyan-bright);
  }
  a.link:hover .name,
  a.link:focus-visible .name {
    color: var(--fg);
  }
  @media (max-width: 40rem) {
    .node {
      position: static;
      transform: none;
    }
  }
</style>
