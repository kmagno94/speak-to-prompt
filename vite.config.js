import { defineConfig, loadEnv } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFileSync, copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

/* "staging" when the deploy builds the staging branch (APP_CHANNEL=staging), else "live".
   lib/channel.js uses it for the STAGING badge and the separate saved data. */
const CHANNEL = process.env.APP_CHANNEL === 'staging' ? 'staging' : 'live';
/* Dev tools (AGT-251): only staging builds, the dev server, and the test build (DEV_TOOLS=1, set by
   npm test) carry them. The live build leaves them out at build time, so their code never ships. */
const DEV_OK = CHANNEL === 'staging' || process.env.DEV_TOOLS === '1' || process.argv.includes('serve') || !process.argv.includes('build');
const SEMVER = JSON.parse(readFileSync(path.join(here, 'package.json'), 'utf8')).version;
/* Staging only: live's version, passed in by the deploy (LIVE_SEMVER), so the Test lab knows
   which releases.json builds aren't live yet. Empty locally and in tests. */
const LIVE_SEMVER = CHANNEL === 'staging' ? String(process.env.LIVE_SEMVER || '').slice(0, 20) : '';

/* The commit the page was built from, shown in problem reports. */
function appVersion() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: here }).toString().trim(); } catch (e) { return 'dev'; }
}

/* version.json: the commit this build came from, so an open tab can tell when a
   newer version is live and offer to reload. */
function versionJson() {
  return {
    name: 'version-json',
    writeBundle(opts) { writeFileSync(path.join(opts.dir, 'version.json'), JSON.stringify({ version: appVersion() }) + '\n'); }
  };
}

/* Home screen icon and name (AGT-7): the head tags and manifest.webmanifest for this channel, so
   staging and live install as two different apps. Icons: scripts/make-icons.mjs (Crumple Pal: pal-app for the home screen, pal-tab for the browser tab).
   The manifest's own link is added by app/lib/install.js, which skips iPhones and iPads. */
const APP_NAME = CHANNEL === 'staging' ? 'JP Staging' : 'JumblePal';
function homeScreenApp() {
  let base = '/';
  const icon = (size) => `icons/${CHANNEL}-${size}.png`;
  const manifest = {
    name: APP_NAME, short_name: APP_NAME, start_url: './', scope: './', display: 'standalone',
    theme_color: '#F6F1E8', background_color: '#F6F1E8',
    icons: [
      { src: icon('192'), sizes: '192x192', type: 'image/png' },
      { src: icon('512'), sizes: '512x512', type: 'image/png' },
      { src: icon('maskable-512'), sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
  return {
    name: 'home-screen-app',
    configResolved(config) { base = config.base; },
    transformIndexHtml() {
      const tag = (tag, attrs) => ({ tag, attrs, injectTo: 'head' });
      return [
        tag('link', { rel: 'icon', type: 'image/png', sizes: '192x192', href: base + icon('tab-192') }),
        tag('link', { rel: 'apple-touch-icon', href: base + icon('apple-180') }),
        tag('meta', { name: 'apple-mobile-web-app-title', content: APP_NAME }),
        /* the page's own background (tokens.css --bg), Paper and Night desk */
        tag('meta', { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#F6F1E8' }),
        tag('meta', { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#121A2B' })
      ];
    },
    writeBundle(opts) { writeFileSync(path.join(opts.dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n'); }
  };
}

/* Content-Security-Policy (security pass 12/04), built pages only (the dev server needs
   its own inline scripts). The page may only run its own scripts, and may only talk to
   itself, Google's Gemini API (straight from the phone with the person's own key), and the
   report relay (from .env). Fonts are self-hosted (v2.1.125). Styles allow inline because Svelte
   sets style attributes. GitHub Pages can't send headers, so frame-ancestors can't be set here. */
function csp(...relays) {
  const origin = (r) => { try { return r ? new URL(r).origin : ''; } catch (e) { return ''; } };
  const relayOrigin = [...new Set(relays.map(origin).filter(Boolean))].join(' ');
  const rules = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://generativelanguage.googleapis.com" + (relayOrigin ? ' ' + relayOrigin : ''),
    "manifest-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "worker-src 'self'"
  ];
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: rules.join('; ') }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' }
      ];
    }
  };
}

/* First load (AGT-149): the title and an empty box in index.html paint before anything big arrives. A style sheet in the head would
   hold that paint back, so it goes to the end of the body (the app's script still waits for it), and boot.js gets staging's key prefix.
   Vite adds a late screen's styles to the head, which would now put them before the main sheet and let it win ties, so they go to the
   end of the body too: same order as before. */
function firstPaint() {
  return {
    name: 'first-paint',
    transform(code, id) {
      if (!id.includes('vite/preload-helper')) return;
      if (!code.includes('document.head.appendChild(')) throw new Error('first-paint: Vite changed how it adds late styles, so check they still come after the main style sheet');
      return { code: code.replaceAll('document.head.appendChild(', 'document.body.appendChild('), map: null };
    },
    transformIndexHtml: { order: 'post', handler(html) {
      const css = [];
      if (CHANNEL === 'staging') html = html.replace('</head>', () => STG_BOOT + '</head>');
      html = html.replace(/[ \t]*<link rel="stylesheet"[^>]*>\n?/g, (tag) => { css.push(tag.trim()); return ''; });
      return html.replace('</body>', () => css.map((c) => c + '\n').join('') + '</body>').replace(/(<script src="[^"]*boot\.js")/, `$1 data-k="${CHANNEL === 'staging' ? 'stg:' : ''}"`);
    } }
  };
}

/* Staging's badge and buttons push its page down, so its first picture starts lower: the badge is one line or two, and the buttons
   take a second row on a narrow phone with dev tools on (boot.js adds .bootdev). Never in the live page. */
const STG_BOOT = '<style>#boot > div { top: 97.5px; } @media (max-width: 555px) { #boot > div { top: 115px; } } @media (max-width: 402px) { .bootdev #boot > div { top: 167px; } }</style>\n';

/* "Speak to Prompt stack": the framework and build tool this repo is built with,
   read from the installed packages, so the suggested answer stays right if the
   stack ever changes (for example "Svelte 5 + Vite 8"). */
const STACK_NAMES = [['svelte', 'Svelte'], ['react', 'React'], ['vue', 'Vue'], ['solid-js', 'Solid'], ['astro', 'Astro'], ['next', 'Next.js'], ['vite', 'Vite']];
function stackLabel() {
  const parts = [];
  for (const [pkg, name] of STACK_NAMES) {
    try {
      const v = JSON.parse(readFileSync(path.join(here, 'node_modules', pkg, 'package.json'), 'utf8')).version;
      parts.push(name + ' ' + String(v).split('.')[0]);
    } catch (e) { /* not part of this stack */ }
  }
  return parts.join(' + ') || 'Svelte 5 + Vite 8';
}

/* usage.json, tuning.json, lessons.json, bench.json, flowbench.json, benchbuild.json, contextbench.json, ideas-done.json, and releases.json stay at the repo root, where the Usage
   Check and the review task update them. This serves them in dev and copies them next to
   the built page. */
const ROOT_JSON = ['usage.json', 'tuning.json', 'lessons.json', 'bench.json', 'flowbench.json', 'benchbuild.json', 'contextbench.json', 'ideas-done.json', 'releases.json'];
function rootJson() {
  return {
    name: 'root-json',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = ROOT_JSON.find((f) => req.url && new RegExp('/' + f.replace('.', '\\.') + '(\\?|$)').test(req.url));
        if (!name || !existsSync(path.join(here, name))) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(readFileSync(path.join(here, name)));
      });
    },
    writeBundle(opts) { for (const f of ROOT_JSON) if (existsSync(path.join(here, f))) copyFileSync(path.join(here, f), path.join(opts.dir, f)); }
  };
}

// The app's source lives in app/. GitHub Pages serves it at /speak-to-prompt/,
// so the deploy workflow passes that in BASE_PATH; locally it stays "/".
// Staging passes "./" (v2.1.89): every file is found next to the page, so the build works at
// any address and needs no rebuild when the site moves to jumblepal.com (Phase 3).
const viteEnv = loadEnv('production', here, 'VITE_');   // .env, with real environment variables on top

/* The first load (AGT-149, AGT-303): code the main page shares with the screens that open later. Left alone, the bundler makes a small
   file of its own for each mix of screens using it (four by v2.1.230), and small files zip badly. One file is about 2 KB less. */
const SHARED = /node_modules\/(?:svelte|clsx|esm-env)\/|app\/lib\/(?:nocount|food|road|road\.svelte|motion|homecard\.svelte|secrets)\.js$/;

export default defineConfig({
  root: path.join(here, 'app'),
  envDir: here,
  base: process.env.BASE_PATH || '/',
  plugins: [svelte(), rootJson(), versionJson(), homeScreenApp(), firstPaint(), csp(viteEnv.VITE_REPORT_RELAY || process.env.VITE_REPORT_RELAY || '')],
  define: { __APP_VERSION__: JSON.stringify(appVersion()), __STACK__: JSON.stringify(stackLabel()), __CHANNEL__: JSON.stringify(CHANNEL), __DEV_OK__: JSON.stringify(DEV_OK), __SEMVER__: JSON.stringify(SEMVER), __LIVE_SEMVER__: JSON.stringify(LIVE_SEMVER) },
  build: { outDir: path.join(here, 'dist'), emptyOutDir: true, target: 'safari16',
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'shared', test: SHARED }] } } } }
});
