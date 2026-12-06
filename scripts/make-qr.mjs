/* Makes app/lib/shareqr.js: the QR code on the Share JumblePal card, drawn ahead of time
   so the app downloads no QR code and calls no QR service. Run after changing SHARE_URL:
   node scripts/make-qr.mjs   (tests/shareqr.test.mjs fails if the file is out of date) */
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';

export const SHARE_URL = 'https://jumblepal.com/';

export function makeQr(url = SHARE_URL) {
  const q = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const n = q.modules.size, rows = [];
  for (let y = 0; y < n; y++) {
    let r = '';
    for (let x = 0; x < n; x++) r += q.modules.get(y, x) ? '1' : '0';
    rows.push(r);
  }
  /* One path: a 1x1 square per dark module, joined along each row. */
  let d = '';
  rows.forEach((r, y) => { for (const m of r.matchAll(/1+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; });
  return { size: n, rows, d };
}

export function moduleText(url = SHARE_URL) {
  const { size, rows, d } = makeQr(url);
  return `/* Made by scripts/make-qr.mjs, do not edit by hand. The QR on the Share JumblePal card. */
export const SHARE_URL = ${JSON.stringify(url)};
export const QR_SIZE = ${size};
export const QR_PATH = ${JSON.stringify(d)};
export const QR_ROWS = ${JSON.stringify(rows)};
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('../app/lib/shareqr.js', import.meta.url), moduleText());
  console.log('Wrote app/lib/shareqr.js for', SHARE_URL);
}
