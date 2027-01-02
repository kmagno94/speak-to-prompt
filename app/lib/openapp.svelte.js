/* 📱 Open the AI's app from the Home Screen icon (AGT-302 fix 3, Kevin's Link lab results 12/29 on his iPhone). There, the
   website links for ChatGPT and Perplexity stay in a browser, and only their app links open the app. Claude's and Gemini's
   website links already open theirs, and Safari never gets an app link: it asks first, and shows an error with no app.
   An app link does nothing when the app isn't installed, so if this page is still showing a moment after the tap,
   `missed` holds the name and the page offers the website. Nothing is saved, and the prompt is never in a link.
   Car mode's My apps (AGT-303) makes its own OpenApp, so a miss there never shows under a finished prompt. */
import { AIS, appLink } from './ais.js';
import { standalone } from './homecard.svelte.js';

const WAIT = 2500;

export class OpenApp {
  missed = $state('');
  #timer = 0;
  #left = false;
  constructor() {
    if (typeof document === 'undefined') return;
    const left = () => { this.#left = true; };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') left(); });
    window.addEventListener('pagehide', left);
  }
  link(ai) { return appLink(ai, navigator.userAgent, standalone()); }
  site(name) { return AIS.find((a) => a.name === name)?.href; }
  /* link: what the tap opened. A website needs no check. */
  tapped(name, link = this.link(AIS.find((a) => a.name === name))) {
    this.clear();
    if (!link || /^https:/.test(link)) return;
    this.#left = false;
    this.#timer = setTimeout(() => { if (!this.#left && document.visibilityState !== 'hidden') this.missed = name; }, WAIT);
  }
  clear() { clearTimeout(this.#timer); this.missed = ''; }
}
export const openApp = new OpenApp();
