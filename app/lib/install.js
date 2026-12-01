/* Home screen icon and name (AGT-7). Android and computers get the web app manifest, so Chrome
   can offer Install app. iPhones and iPads don't: their icon and name come from the head tags
   (vite.config.js), and the manifest would turn Add to Home Screen into a separate app on iOS,
   where the mic doesn't work yet and the saved key isn't shared. */
export const appleTouchDevice = (ua, touches) => /iPhone|iPad|iPod/.test(ua || '') || (/Macintosh/.test(ua || '') && touches > 1);

export function addManifest() {
  if (appleTouchDevice(navigator.userAgent, navigator.maxTouchPoints)) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = import.meta.env.BASE_URL + 'manifest.webmanifest';
  document.head.append(link);
}
