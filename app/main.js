// channel.js comes first: on the staging build it prefixes saved keys before anything reads them.
import { showStagingBadge } from './lib/channel.js';
import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { addManifest } from './lib/install.js';

/* The font sheet loads as "print" so it never holds up the first screen; switch it on once
   it's in (index.html). Done here, not in an inline onload, so the CSP can stay strict. */
const fontSheet = document.getElementById('fontSheet');
if (fontSheet) { if (fontSheet.sheet) fontSheet.media = 'all'; else fontSheet.addEventListener('load', () => { fontSheet.media = 'all'; }); }

showStagingBadge();
addManifest();
mount(App, { target: document.getElementById('app') });
