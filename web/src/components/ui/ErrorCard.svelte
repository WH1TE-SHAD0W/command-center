<script lang="ts">
  let { title, message }: { title: string; message: string } = $props();
</script>

<section role="alert" data-state="error">
  <h2>{title}</h2>
  <p>{message}</p>
</section>

<style>
  section {
    padding: 16px 24px;
    border: 1px solid var(--error);
    border-radius: 12px;
  }
  h2 {
    margin: 0;
    font: 400 11px var(--mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--error);
  }
  p {
    margin: 4px 0 0;
  }
</style>
