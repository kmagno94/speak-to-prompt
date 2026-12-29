// channel.js comes first: on the staging build it prefixes saved keys before anything reads them.
import { showStagingBadge } from './lib/channel.js';
// fresh.js next: a #fresh link (staging and test builds) clears the first-visit flags before anything reads them.
import './lib/fresh.js';
import { applyTheme } from './lib/theme.js';
import { mount } from 'svelte';
import './tokens.css';
import './app.css';
import App from './App.svelte';
import { addManifest } from './lib/install.js';
import { persistStorage } from './lib/homecard.svelte.js';
import { visit } from './lib/count.js';

/* Fonts (v2.1.125): Fredoka and Nunito are self-hosted woff2 files (tokens.css, app/public/fonts),
   with font-display: swap, so nothing goes to Google Fonts and the first screen never waits on them. */

/* The saved theme (Paper, Night desk, Classic) goes on before the first paint (lib/theme.js). */
applyTheme();
/* #129 follow-up: someone who has used the app skips the tagline, decided before the first paint (app.css html.used). */
try { if (localStorage.getItem('stp-started') === '1') document.documentElement.classList.add('used'); } catch (e) {}
showStagingBadge();
/* Staging's own address (v2.1.116): Move my staging data. Staging builds only; the live build drops it. */
if (__CHANNEL__ === 'staging') import('./lib/move.js').then((m) => m.showMove()).catch(() => {});
addManifest();
/* #87 slice 4: ask the browser to keep this site's storage, silently, on every load. */
persistStorage();
mount(App, { target: document.getElementById('app') });
/* The page before the page (index.html, AGT-149) has done its job. It stays two more frames, while things like First time? find
   their spot out of sight (app.css hides .wrap until .booted), so the page shows up already settled. The title and box are there
   already, so they skip their welcome fade. The timer is for a tab in the background, where frames don't run. */
const boot = document.getElementById('boot');
if (boot) boot.style.pointerEvents = 'none';
const show = () => { document.documentElement.classList.add('booted'); boot?.remove(); };
const settle = () => { requestAnimationFrame(() => requestAnimationFrame(show)); setTimeout(show, 300); };
/* Staging's buttons load late and push the page down, so staging waits for them, 1.5 seconds at most. */
if (__CHANNEL__ === 'staging') { const t0 = Date.now(), wait = () => (document.getElementById('stageBar') || Date.now() - t0 > 1500 ? settle() : setTimeout(wait, 30)); wait(); }
else settle();
/* Pal's Pulse (AGT-252, 12/15): one anonymous visit per browser session, live only (lib/count.js). */
visit();
