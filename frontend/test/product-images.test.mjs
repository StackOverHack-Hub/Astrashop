import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { sampleItems } from '../../backend/sample-items.mjs';

const context = vm.createContext({});
const modules = new Map();
const synthetic = (name, values) => new vm.SyntheticModule(Object.keys(values), function () {
  for (const [key, value] of Object.entries(values)) this.setExport(key, value);
}, { context, identifier: name });
modules.set('react', synthetic('react', React));
modules.set('react/jsx-runtime', synthetic('react/jsx-runtime', jsx));
async function load(name) {
  if (modules.has(name)) return modules.get(name);
  const source = await readFile(new URL(`../src/${name}.tsx`, import.meta.url), 'utf8').catch(() => readFile(new URL(`../src/${name}.ts`, import.meta.url), 'utf8'));
  const javascript = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const module = new vm.SourceTextModule(javascript, { context, identifier: name });
  modules.set(name, module);
  await module.link((specifier) => load(specifier.replace(/^\.\//, '')));
  return module;
}
const component = await load('ProductImage');
await component.evaluate();
const { ProductImage } = component.namespace;
const { referencePhoto } = modules.get('product-photo-match').namespace;
const { productPhotos } = modules.get('product-photos').namespace;

// Read JPEG dimensions so a bad download or inaccurate srcset descriptor fails the check.
function jpegSize(buffer) {
  assert.equal(buffer.readUInt16BE(0), 0xffd8);
  let offset = 2;
  while (offset < buffer.length) {
    assert.equal(buffer[offset++], 0xff);
    while (buffer[offset] === 0xff) offset++;
    const marker = buffer[offset++];
    const length = buffer.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    offset += length;
  }
  throw new Error('No JPEG frame found');
}

test('every bundled photograph has valid responsive copies and source attribution', async () => {
  assert.equal(new Set(productPhotos.map(({ id }) => id)).size, productPhotos.length);
  let bytes = 0;
  for (const photo of productPhotos) {
    assert.ok(photo.author && photo.source.startsWith('https://commons.wikimedia.org/wiki/File:'));
    assert.ok(photo.license === 'Public domain' || photo.licenseUrl.startsWith('https://'));
    assert.equal(photo.variants.length, 2);
    assert.ok(photo.variants[1].width > photo.variants[0].width);
    for (const variant of photo.variants) {
      assert.match(variant.src, /^\/images\/products\/[a-z-]+-(480|960)\.jpg$/);
      const data = await readFile(new URL(`../public${variant.src}`, import.meta.url));
      assert.deepEqual(jpegSize(data), { width: variant.width, height: variant.height });
      bytes += data.length;
    }
  }
  assert.ok(bytes < 3_000_000, `Reference image budget exceeded: ${bytes}`);
});

test('catalog matches keep laboratory and drawing supplies distinct', () => {
  const expected = ['paper-sheets', 'drawing-kit', 'french-curves', 'notebook', 'notebook', 'paper-sheets', 'graph-paper', 'calculator', 'lab-coat', 'goggles', 'breadboard', 'jumper-wires'];
  assert.deepEqual(sampleItems().map(({ name }) => referencePhoto(name)?.id), expected);
  assert.equal(referencePhoto('Bicycle tune-up', 'service')?.id, 'bicycle');
  assert.equal(referencePhoto('Help with first-year lab setup', 'favor')?.id, 'laboratory');
  assert.equal(referencePhoto('Ｓｃｉｅｎｔｉｆｉｃ calculator').id, 'calculator');
  assert.equal(referencePhoto('<script>unexpected title</script>'), undefined);
});

test('shop uploads lead and are never marked as reference photographs', () => {
  const html = renderToStaticMarkup(React.createElement(ProductImage, { name: 'Safety goggles', photoUrl: '/photos/actual-item.jpg' }));
  assert.match(html, /src="\/photos\/actual-item.jpg"/);
  assert.match(html, /alt="Safety goggles"/);
  assert.doesNotMatch(html, /Reference photo|srcSet=/);
});

test('reference photographs disclose their purpose and use local responsive sources', () => {
  const html = renderToStaticMarkup(React.createElement(ProductImage, { name: 'Mini drafter', large: true }));
  assert.match(html, /Reference photo/);
  assert.match(html, /actual item may differ/);
  assert.match(html, /srcSet="\/images\/products\/drawing-kit/);
  assert.match(html, /loading="eager"/);
  assert.doesNotMatch(html, /src="https?:/);
});

test('unknown items never acquire an unrelated product photograph', () => {
  const html = renderToStaticMarkup(React.createElement(ProductImage, { name: 'Laptop stand' }));
  assert.match(html, /Photo not added/);
  assert.doesNotMatch(html, /<img|Reference photo/);
});
