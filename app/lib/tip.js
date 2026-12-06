/* Tip jar (AGT-18): the Ko-fi link. Set VITE_TIP_URL in .env to turn the callout on
   (app/TipBanner.svelte); empty shows nothing anywhere. */
export const TIP_URL = import.meta.env.VITE_TIP_URL || '';
