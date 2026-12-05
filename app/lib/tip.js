/* Tip jar (AGT-18, slice 1): a plain link to the JumblePal Ko-fi page, no widget, no
   script, no tracker. Set VITE_TIP_URL in .env to turn it on; empty shows nothing.
   It stays empty until the Ko-fi/Stripe public details are cleaned up (Kevin's
   pre-launch blocker: the support phone moves off his personal number). */
export const TIP_URL = import.meta.env.VITE_TIP_URL || '';
export const TIP_LEAD = 'Made by one coffee roaster.';
export const TIP_TEXT = '☕ Keep the pal caffeinated';
