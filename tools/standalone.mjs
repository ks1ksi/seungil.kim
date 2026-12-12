import { writeFileSync } from 'node:fs';
import { render } from './document.mjs';

const html = render(true);
const dest = process.argv[2] ?? 'seungil-kim.html';
writeFileSync(dest, html);
console.log(dest, Buffer.byteLength(html), 'bytes');
