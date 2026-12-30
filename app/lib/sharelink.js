/* Links you hand to someone else (Copy link and the QR codes for Simple, Guide me, key setup, and a starter) (AGT-302).
   The staging build hands out live links, like Share JumblePal does (AGT-265). Any other build: this page.
   The build says which it is (lib/channel.js), so staging's own address never ends up in the live files (AGT-251).
   📲 Move to another device doesn't use this: it's for your own devices, so it keeps the page it's on. */
import { IS_STAGING } from './channel.js';
import { SHARE_URL } from './shareqr.js';

export function shareLink(hash, at = location, staging = IS_STAGING) {
  const own = /^(localhost|127\.0\.0\.1)$/.test(at.hostname);   /* a staging build being tested on a computer */
  return (staging && !own ? SHARE_URL : at.origin + at.pathname) + hash;
}
