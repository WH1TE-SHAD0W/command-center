<script lang="ts">
  // The centre of the Bridge: the ship's intelligence, drawn as turning rings around a core (THM-005 AC1).
  // The rings are decoration, so they are hidden from assistive tech. They stop when the browser asks
  // for reduced motion (THM-006 AC2, through the theme's tokens).
  let { label }: { label: string } = $props();
</script>

<div class="orb" data-role="centre">
  <svg class="rings" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <circle class="ring outer" cx="50" cy="50" r="48" />
    <circle class="ring middle" cx="50" cy="50" r="38" />
    <circle class="ring inner" cx="50" cy="50" r="28" />
  </svg>
  <span class="core"></span>
  <span class="label">{label}</span>
</div>

<style>
  .orb {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 46%;
    aspect-ratio: 1;
  }
  .rings {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .ring {
    fill: none;
    stroke: var(--line);
    stroke-width: 0.4;
    transform-box: view-box;
    transform-origin: center;
  }
  .outer {
    stroke-dasharray: 1.5 3;
    animation: turn 90s linear infinite;
  }
  .middle {
    stroke: var(--cyan);
    stroke-dasharray: 22 6;
    animation: turn 50s linear infinite reverse;
  }
  .inner {
    stroke: var(--border);
    stroke-width: 0.6;
    animation: turn 30s linear infinite;
  }
  .core {
    width: 22%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--gold);
    box-shadow: 0 0 28px var(--gold);
  }
  .label {
    font: 400 12px var(--mono);
    letter-spacing: 0.3em;
    text-transform: uppercase;
    color: var(--cyan-bright);
  }
  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
  @media (max-width: 40rem) {
    .orb {
      position: relative;
      left: auto;
      top: auto;
      transform: none;
      width: min(70vw, 280px);
      margin: 8px auto 16px;
    }
  }
</style>
