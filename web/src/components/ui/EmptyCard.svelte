<script lang="ts">
  let { message }: { message: string } = $props();
</script>

<p data-state="empty">{message}</p>

<style>
  p {
    margin: 0;
    padding: 32px 24px;
    border: 1px dashed var(--border);
    border-radius: 12px;
    text-align: center;
    color: var(--muted);
  }
</style>
