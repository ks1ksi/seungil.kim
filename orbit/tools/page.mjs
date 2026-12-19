import { writeFileSync } from 'node:fs';
import { runtime } from './build.mjs';
import { render } from './document.mjs';

const files = runtime();
files.set('index.html', render(false, files));
for (const [name, source] of files) writeFileSync('dist/' + name, source);
