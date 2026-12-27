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
/* Pal's Pulse (AGT-252, 12/15): one anonymous visit per browser session, live only (lib/count.js). */
visit();
