import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const REPOSITORY_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const GENERATED_PATH = 'apps/mobile/src/lib/native-garment-templates.ts';
export const COLOUR_TOKEN = '__SWATCHWELL_COLOUR__';
export const NAMESPACE_TOKEN = '__SWATCHWELL_NAMESPACE__';
export const GARMENT_SOURCES = [
  {
    role: 'upper', path: 'apps/web/public/garments/bovenstuk.svg.gz',
    background: 'm-593-1485h1e3v1568h-1e3z', transform: 'translate(500 162)',
    paths: 17, colours: 14,
  },
  {
    role: 'shirt', path: 'apps/web/public/garments/shirt.svg.gz',
    background: 'm-726-801h1e3v1326h-1e3z', transform: 'translate(500 337)',
    paths: 18, colours: 8,
  },
  {
    role: 'trousers', path: 'apps/web/public/garments/broek.svg.gz',
    background: 'm-353-875h685v2e3h-685z', transform: 'translate(657)',
    paths: 8, colours: 4,
  },
];

// Match the existing web GarmentPreview operation exactly. The expected suffix
// below makes a source change require review rather than silently deleting art.
const WEB_BACKGROUND = /(<path d=")([\s\S]*)(m-?[\d.e+-]+-?[\d.e+-]+h[\d.e+-]+v[\d.e+-]+h-[\d.e+-]+z)(" fill="#fff")/;
const SOURCE_ROOT = /^<svg width="2e3pt" height="2e3pt" viewBox="0 0 2e3 2e3" xmlns="http:\/\/www.w3.org\/2000\/svg" xmlns:xlink="http:\/\/www.w3.org\/1999\/xlink">\s*([\s\S]*?)\s*<\/svg>\s*$/;
// This accepts only the small, known source vocabulary. It is intentionally not
// a general SVG sanitizer: new elements/attributes need an explicit review.
const SOURCE_TAG = /^(?:<\/?defs>|<clipPath id="[abc]">|<\/clipPath>|<g(?: id="[abc]")?(?: clip-path="url\(#[abc]\)")?>|<\/g>|<path d="[-+.\deE,\sMmZzLlHhVvCcSsQqTtAa]+"(?: fill="#fff")?\/>|<rect width="[\d.e+-]+" height="[\d.e+-]+"\/>|<use transform="translate\([\d. ]+\)" xlink:href="#[abc]"\/>)$/;

export function prepareGarmentTemplate(svg, source) {
  const root = svg.match(SOURCE_ROOT);
  assert.ok(root, `${source.path}: unexpected SVG root`);
  assert.ok(!svg.includes(COLOUR_TOKEN) && !svg.includes(NAMESPACE_TOKEN), 'Reserved template token in source');
  const inner = root[1];
  const tags = inner.match(/<[^>]*>/g) ?? [];
  assert.equal(inner.replace(/<[^>]*>/g, '').trim(), '', `${source.path}: unexpected text`);
  assert.ok(tags.every(tag => SOURCE_TAG.test(tag)), `${source.path}: unsupported SVG structure`);
  assert.equal((inner.match(/<path /g) ?? []).length, source.paths, `${source.path}: path count changed`);
  assert.equal((inner.match(/fill="#fff"/g) ?? []).length, source.colours, `${source.path}: fill count changed`);
  assert.deepEqual([...inner.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]).sort(), ['a', 'b', 'c']);
  assert.deepEqual([...inner.matchAll(/(?:url\(#([^)]*)\)|xlink:href="#([^"]+)")/g)]
    .map(match => match[1] ?? match[2]).sort(), ['a', 'b', 'c']);
  assert.ok(inner.includes(`<use transform="${source.transform}" xlink:href="#a"/>`), `${source.path}: placement changed`);

  let removed = 0;
  const cleaned = inner.replace(WEB_BACKGROUND, (_match, start, geometry, background, end) => {
    assert.equal(background, source.background, `${source.path}: background geometry changed`);
    removed += 1;
    return start + geometry + end;
  });
  assert.equal(removed, 1, `${source.path}: expected one background rectangle`);
  assert.ok(!cleaned.includes(source.background), `${source.path}: background remained`);

  return cleaned
    .replace(/fill="#fff"/g, `fill="${COLOUR_TOKEN}"`)
    .replace(/\bid="([abc])"/g, `id="${NAMESPACE_TOKEN}-$1"`)
    .replace(/url\(#([abc])\)/g, `url(#${NAMESPACE_TOKEN}-$1)`)
    .replace(/xlink:href="#([abc])"/g, `xlink:href="#${NAMESPACE_TOKEN}-$1"`);
}

const sha256 = value => createHash('sha256').update(value).digest('hex');

export function generateNativeGarmentTemplates(root = REPOSITORY_ROOT) {
  const templates = GARMENT_SOURCES.map(source => {
    const compressed = readFileSync(resolve(root, source.path));
    const svg = gunzipSync(compressed).toString('utf8');
    return `  ${source.role}: {\n`
      + `    source: ${JSON.stringify(source.path)},\n`
      + `    compressedSha256: ${JSON.stringify(sha256(compressed))},\n`
      + `    svgSha256: ${JSON.stringify(sha256(svg))},\n`
      + `    innerXml: ${JSON.stringify(prepareGarmentTemplate(svg, source))},\n`
      + '  },';
  }).join('\n');
  return '// Generated from the existing web garment artwork. Do not edit by hand.\n'
    + '// Regenerate: node scripts/generate-native-garment-templates.mjs\n'
    + '// Verify: node scripts/generate-native-garment-templates.mjs --check\n'
    + '// Original paths, clips, and translations are preserved; only the web\n'
    + '// background suffix, white-fill tokens, and local definition IDs change.\n\n'
    + `export const NATIVE_GARMENT_COLOUR_TOKEN = ${JSON.stringify(COLOUR_TOKEN)};\n`
    + `export const NATIVE_GARMENT_NAMESPACE_TOKEN = ${JSON.stringify(NAMESPACE_TOKEN)};\n\n`
    + 'export const NATIVE_GARMENT_TEMPLATES = {\n' + templates + '\n} as const;\n';
}

export function synchronizeNativeGarmentTemplates({ root = REPOSITORY_ROOT, check = false } = {}) {
  const output = resolve(root, GENERATED_PATH);
  const expected = generateNativeGarmentTemplates(root);
  const actual = existsSync(output) ? readFileSync(output, 'utf8') : null;
  if (actual === expected) return false;
  if (check) throw new Error(`${GENERATED_PATH} is missing or stale. Run node scripts/generate-native-garment-templates.mjs`);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, expected);
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--check'), 'Usage: node scripts/generate-native-garment-templates.mjs [--check]');
    const changed = synchronizeNativeGarmentTemplates({ check: args[0] === '--check' });
    console.log(`${changed ? 'Generated' : 'Verified'} ${GENERATED_PATH}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
