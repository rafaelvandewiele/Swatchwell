import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  COLOUR_TOKEN, GARMENT_SOURCES, GENERATED_PATH, NAMESPACE_TOKEN,
  generateNativeGarmentTemplates, prepareGarmentTemplate,
} from './generate-native-garment-templates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const original = source => gunzipSync(readFileSync(resolve(root, source.path))).toString('utf8');
const paths = xml => [...xml.matchAll(/\bd="([^"]+)"/g)].map(match => match[1]);

describe('bundled native garment generation', () => {
  it('reproduces the committed module deterministically with provenance for every compressed and decoded source', () => {
    const expected = generateNativeGarmentTemplates(root);
    expect(generateNativeGarmentTemplates(root)).toBe(expected);
    expect(readFileSync(resolve(root, GENERATED_PATH), 'utf8')).toBe(expected);
    for (const source of GARMENT_SOURCES) {
      const compressed = readFileSync(resolve(root, source.path));
      const hash = value => createHash('sha256').update(value).digest('hex');
      expect(expected).toContain(`source: ${JSON.stringify(source.path)}`);
      expect(expected).toContain(`compressedSha256: ${JSON.stringify(hash(compressed))}`);
      expect(expected).toContain(`svgSha256: ${JSON.stringify(hash(gunzipSync(compressed)))}`);
    }
    expect(expected).not.toContain(root);
  });

  it.each(GARMENT_SOURCES)('preserves $role paths, clips, source placement and tint order after the one web background removal', source => {
    const svg = original(source);
    const template = prepareGarmentTemplate(svg, source);
    const before = paths(svg);
    expect(before.filter(path => path.endsWith(source.background))).toHaveLength(1);
    expect(paths(template)).toEqual(before.map(path => path.endsWith(source.background)
      ? path.slice(0, -source.background.length) : path));
    expect(template).not.toContain(source.background);
    expect(template.match(new RegExp(`fill="${COLOUR_TOKEN}"`, 'g'))).toHaveLength(source.colours);
    expect(template).toContain(`<use transform="${source.transform}" xlink:href="#${NAMESPACE_TOKEN}-a"/>`);
    expect([...template.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]).sort())
      .toEqual(['a', 'b', 'c'].map(id => `${NAMESPACE_TOKEN}-${id}`));
    // Clip rectangles and implicit black paths are not tinted or reordered.
    const reverted = template.replaceAll(COLOUR_TOKEN, '#fff').replaceAll(`${NAMESPACE_TOKEN}-`, '');
    expect(reverted).toBe(svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')).trim().replace(source.background, ''));
  });

  it('stops regeneration when source geometry or the supported local-only SVG vocabulary changes', () => {
    const source = GARMENT_SOURCES[0];
    const svg = original(source);
    for (const changed of [
      svg.replace(source.background, 'm-1-2h1v2h-1z'),
      svg.replace('<defs>', '<defs><image href="https://example.test/garment.png"/>'),
      svg.replace('xlink:href="#a"', 'xlink:href="https://example.test/art.svg#a"'),
      svg.replace('<g id="a"', '<g onload="alert(1)" id="a"'),
      svg.replace('fill="#fff"', 'fill="currentColor"'),
      svg.replace('viewBox="0 0 2e3 2e3"', 'viewBox="0 0 1000 1000"'),
    ]) expect(() => prepareGarmentTemplate(changed, source)).toThrow();
  });

  it('checks missing/stale output without writing and regenerates from any working directory', () => {
    const fixture = mkdtempSync(join(tmpdir(), 'swatchwell-garments-'));
    try {
      const script = join(fixture, 'scripts/generate-native-garment-templates.mjs');
      mkdirSync(dirname(script), { recursive: true });
      copyFileSync(resolve(root, 'scripts/generate-native-garment-templates.mjs'), script);
      for (const source of GARMENT_SOURCES) {
        const destination = resolve(fixture, source.path);
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(resolve(root, source.path), destination);
      }
      const invoke = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: tmpdir(), encoding: 'utf8' });
      const output = resolve(fixture, GENERATED_PATH);
      const missing = invoke('--check');
      expect(missing.status).toBe(1);
      expect(missing.stderr).toContain('missing or stale');
      expect(existsSync(output)).toBe(false);
      expect(invoke().status).toBe(0);
      expect(readFileSync(output, 'utf8')).toBe(generateNativeGarmentTemplates(root));
      expect(invoke('--check').status).toBe(0);
      writeFileSync(output, 'stale template\n');
      expect(invoke('--check').status).toBe(1);
      expect(readFileSync(output, 'utf8')).toBe('stale template\n');
      expect(invoke('--unknown').status).toBe(1);
      expect(readFileSync(output, 'utf8')).toBe('stale template\n');
      expect(invoke().status).toBe(0);
      expect(readFileSync(output, 'utf8')).toBe(generateNativeGarmentTemplates(root));
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});
