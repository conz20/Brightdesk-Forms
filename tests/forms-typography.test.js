'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const service = require('../src/forms-service');
const {
  FONT_FAMILIES,
  normalizeFontFamily,
  fontFamilyStack,
  setFormFontFamily,
  getFormFontFamily
} = require('../src/forms-typography');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('accepts the eight bundled font families and five Aptos system-only names', () => {
  for (const family of [
    'Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display',
    'Archivo', 'Geist Mono', 'Carter One', 'Aptos', 'Aptos Display',
    'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]) {
    assert.equal(normalizeFontFamily(family), family);
    assert.ok(FONT_FAMILIES.includes(family));
  }
});

test('accepts any font on the computer or in the Brightdesk font list, in any language', () => {
  for (const family of ['Calibri', 'Noto Sans JP', 'Khmer Busra', 'M PLUS 1p', 'メイリオ']) assert.equal(normalizeFontFamily(family), family);
});

test('rejects unsafe CSS font-family values', () => {
  for (const value of ['Inter"; color: red', 'url(javascript:alert(1))', 'Inter; background:url(x)', '', null, 42]) {
    assert.equal(normalizeFontFamily(value), null);
  }
});

test('builds a local font stack with Inter fallback', () => {
  assert.equal(fontFamilyStack('Roboto'), '"Roboto", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('Aptos Display'), '"Aptos Display", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('bad;value'), '"Inter", system-ui, sans-serif');
});

test('saves a form-wide font preference without changing questions or responses', () => {
  let form = service.createForm({ title: 'Customer feedback', description: 'Tell us what you think.' }, { now: '2026-12-14T00:00:00.000Z' });
  form = service.addQuestion(form, { label: 'How was your visit?', type: 'short-text' }, { now: '2026-12-14T00:01:00.000Z', id: 'question-1' });
  form = service.submitResponse(form, { 'question-1': 'Very good' }, { now: '2026-12-14T00:02:00.000Z', id: 'response-1' });
  const updated = setFormFontFamily(form, 'IBM Plex Sans');
  assert.equal(updated.fontFamily, 'IBM Plex Sans');
  assert.deepEqual(updated.questions, form.questions);
  assert.deepEqual(updated.responses, form.responses);
  assert.equal(form.fontFamily, undefined);
  assert.equal(getFormFontFamily(updated), 'IBM Plex Sans');
});

test('form font preference survives existing service operations and JSON persistence', () => {
  let form = service.createForm({ title: 'Research' }, { now: '2026-12-14T00:00:00.000Z' });
  form = setFormFontFamily(form, 'Playfair Display');
  form = service.updateForm(form, { description: 'Updated description' }, { now: '2026-12-14T00:01:00.000Z' });
  const restored = JSON.parse(JSON.stringify(form));
  assert.equal(restored.fontFamily, 'Playfair Display');
  assert.equal(restored.description, 'Updated description');
});

test('normalizes unsafe imported form font preferences before display', () => {
  assert.equal(getFormFontFamily({ fontFamily: 'Carter One' }), 'Carter One');
  assert.equal(getFormFontFamily({ fontFamily: 'url(javascript:alert(1))' }), null);
  assert.equal(getFormFontFamily({}), null);
});

test('Forms loads typography support and applies the saved family to builder and preview', () => {
  const html = read('src/index.html');
  const workspace = read('src/forms-workspace.js');
  assert.ok(html.indexOf('forms-typography.js') >= 0);
  assert.ok(html.indexOf('forms-typography.js') < html.indexOf('forms-workspace.js'));
  assert.ok(html.includes('id="forms-font-family"'));
  assert.ok(workspace.includes('formsTypography.setFormFontFamily('));
  assert.ok(workspace.includes('BrightdeskDocumentText.paint('));
});

test('Forms README explains per-form typography and the Aptos boundary', () => {
  const readme = read('README.md');
  assert.match(readme, /choose a font family for each form/i);
  assert.match(readme, /Aptos is local-system only/i);
});
