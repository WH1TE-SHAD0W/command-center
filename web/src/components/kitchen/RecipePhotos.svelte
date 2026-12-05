<script lang="ts">
  import { PHOTO_SIZES, photoSrcset, photoUrl } from "../../lib/images";

  // The recipe's active photos, newest first (KIT-014 AC1). Only serialisable props: the labels
  // come from the theme, computed by the page. The page renders this only when there is a photo.
  let { photos }: { photos: { id: string; key: string; alt: string; thumb: string }[] } = $props();

  let selected = $state(0);
  const current = $derived(photos[selected]);
</script>

<figure class="photos">
  <div class="main">
    <img
      src={photoUrl(current.key, 960)}
      srcset={photoSrcset(current.key)}
      sizes={PHOTO_SIZES}
      alt={current.alt}
    />
  </div>
  {#if photos.length > 1}
    <div class="thumbs">
      {#each photos as photo, index (photo.id)}
        <button
          type="button"
          aria-label={photo.thumb}
          aria-pressed={index === selected}
          onclick={() => (selected = index)}
        >
          <img src={photoUrl(photo.key, 320)} alt="" />
        </button>
      {/each}
    </div>
  {/if}
</figure>

<style>
  .photos {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin: 0;
  }
  .main {
    width: min(260px, 80vw);
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: 50%;
    border: 1px solid var(--line);
  }
  .main img,
  .thumbs img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .thumbs {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }
  .thumbs button {
    width: 44px;
    height: 44px;
    padding: 2px;
    border: 1px solid var(--line);
    border-radius: 50%;
    overflow: hidden;
    background: transparent;
    cursor: pointer;
    opacity: 0.6;
  }
  .thumbs button[aria-pressed="true"] {
    opacity: 1;
    border-color: var(--cyan-bright);
  }
  .thumbs button:focus-visible {
    outline: 2px solid var(--cyan-bright);
    outline-offset: 2px;
  }
</style>
