(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskFormsTypography = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const FONT_FAMILIES = Object.freeze([
    'Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display',
    'Archivo', 'Geist Mono', 'Carter One',
    'Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]);
  const ALLOWED_FAMILIES = new Set(FONT_FAMILIES);
  function normalizeFontFamily(value) {
    return typeof value === 'string' && ALLOWED_FAMILIES.has(value) ? value : null;
  }
  function fontFamilyStack(value) {
    const family = normalizeFontFamily(value);
    if (!family || family === 'Inter') return '"Inter", system-ui, sans-serif';
    return '"' + family + '", "Inter", system-ui, sans-serif';
  }
  function isRecord(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function setFormFontFamily(form, value) {
    if (!isRecord(form)) throw new TypeError('A form object is required.');
    return { ...form, fontFamily: normalizeFontFamily(value) };
  }
  function getFormFontFamily(form) {
    return isRecord(form) ? normalizeFontFamily(form.fontFamily) : null;
  }
  return Object.freeze({ FONT_FAMILIES, normalizeFontFamily, fontFamilyStack, setFormFontFamily, getFormFontFamily });
});
