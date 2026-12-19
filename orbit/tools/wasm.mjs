// Native toolchain is optional. A clean checkout builds from the checked-in
// SIMD module, and its embedded fingerprint prevents accidental stale builds.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = 'source/software/raster.cpp';
const output = 'source/software/raster.wasm';
const flags = [
  '--target=wasm32-unknown-unknown',
  '-std=c++17',
  '-Wall',
  '-Wextra',
  '-Werror',
  '-O3',
  '-msimd128',
  '-ffp-contract=off',
  '-ffreestanding',
  '-fno-exceptions',
  '-fno-rtti',
  '-nostdlib',
  '-Wl,--no-entry',
  '-Wl,--strip-all',
  '-Wl,--export=__heap_base',
  '-Wl,--export-memory',
  '-Wl,--max-memory=25165824',
  '-Wl,-z,stack-size=8192',
];
// A checkout with core.autocrlf enabled must accept the same compiled module.
const fingerprint = () =>
  createHash('sha256')
    .update(readFileSync(source, 'utf8').replaceAll('\r\n', '\n'))
    .update(flags.join('\n'))
    .digest();
const tag = 'orbit.source';

export function verifyKernel(bytes = readFileSync(output)) {
  const module = new WebAssembly.Module(bytes);
  const [digest] = WebAssembly.Module.customSections(module, tag);
  if (!digest || !fingerprint().equals(new Uint8Array(digest)))
    throw Error('The SIMD renderer is stale. Run npm run build:wasm and commit the module.');
  if (WebAssembly.Module.imports(module).length) throw Error('The renderer must be self-contained');
  const { render, reduce, memory, __heap_base } = new WebAssembly.Instance(module).exports;
  if (
    typeof render !== 'function' ||
    typeof reduce !== 'function' ||
    !memory?.buffer ||
    !__heap_base?.value
  )
    throw Error('Incomplete SIMD renderer exports');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-wasm-'));
  try {
    const compiler =
      process.env.WASM_CXX ||
      (process.env.WASI_SDK_PATH ? join(process.env.WASI_SDK_PATH, 'bin/clang++') : 'clang++');
    const path = join(dir, 'raster.wasm');
    execFileSync(compiler, [...flags, source, '-o', path], { stdio: 'inherit' });
    // WebAssembly custom section 0. Both byte lengths fit a single LEB128 byte.
    const payload = Buffer.concat([Buffer.from([tag.length]), Buffer.from(tag), fingerprint()]);
    const body = Buffer.concat([readFileSync(path), Buffer.from([0, payload.length]), payload]);
    verifyKernel(body);
    writeFileSync(output, body);
    console.log(output, body.length, 'bytes');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
