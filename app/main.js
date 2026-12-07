// channel.js comes first: on the staging build it prefixes saved keys before anything reads them.
import { showStagingBadge } from './lib/channel.js';
// fresh.js next: a #fresh link (staging and test builds) clears the first-visit flags before anything reads them.
import './lib/fresh.js';
import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { addManifest } from './lib/install.js';

/* The font sheet loads as "print" so it never holds up the first screen; switch it on once
   it's in (index.html). Done here, not in an inline onload, so the CSP can stay strict. */
const fontSheet = document.getElementById('fontSheet');
if (fontSheet) { if (fontSheet.sheet) fontSheet.media = 'all'; else fontSheet.addEventListener('load', () => { fontSheet.media = 'all'; }); }

showStagingBadge();
/* Staging's own address (v2.1.116): Move my staging data. Staging builds only; the live build drops it. */
if (__CHANNEL__ === 'staging') import('./lib/move.js').then((m) => m.showMove()).catch(() => {});
addManifest();
mount(App, { target: document.getElementById('app') });
