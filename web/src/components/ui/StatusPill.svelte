<script lang="ts">
  // The status is a value; the words for it come from the caller (THM-002).
  let { status, label }: { status: "ok" | "attention" | "fault"; label: string } = $props();
</script>

<span class="pill" data-status={status}>{label}</span>

<style>
  .pill {
    display: inline-flex;
    padding: 3px 10px;
    border: 1px solid currentColor;
    border-radius: 999px;
    font: 400 10px var(--mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }
  [data-status="ok"] { color: var(--ok); }
  [data-status="attention"] { color: var(--gold); }
  [data-status="fault"] { color: var(--error); }
</style>
