import {writeFileSync} from 'node:fs';
import {render} from './document.mjs';
writeFileSync('dist/index.html',render());
