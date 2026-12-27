"use strict";

// The window side of imported templates in Forms: a Word template opens in the "Form from a Word file" box.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { formPreview } = require("../src/template-form-preview");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("an imported template is drawn in a frame that runs nothing and fetches nothing", () => {
  const gallery = read("frame/template-gallery.js");
  assert.match(gallery, /frame\.setAttribute\(['"]sandbox['"], ['"]['"]\)/);
  assert.match(
    gallery,
    /default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:/,
  );
  assert.doesNotMatch(gallery, /allow-scripts|allow-same-origin/);
});

test("the File page passes the imported templates to the gallery and closes before opening one", () => {
  assert.match(
    read("frame/file-area.js"),
    /own: product\.templates\.own && \{ \.\.\.product\.templates\.own, open: id => then\(\(\) => product\.templates\.own\.open\(id\)\)\(\) \}/,
  );
});

test("a Word template opens in the same box as a chosen Word file, so its questions can be checked first", () => {
  const win = read("forms-window.js");
  assert.match(
    win,
    /open: id => window\.BrightdeskFormsOptions\.fromWord\(ui\(\), \(\) => openTab\(['"]questions['"]\), \(\) => window\.brightdesk\.templates\.open\(id\)\)/,
  );
  const options = read("forms-options.js");
  assert.match(
    options,
    /async function fromWord\(ui, done, load = \(\) => window\.brightdesk\.openFile\(\)\)/,
  );
  assert.match(options, /const file = await load\(\);/);
  const main = read("main.js");
  assert.match(main, /families: \[['"]word['"]\]/);
  assert.match(main, /formPreview\(opened\)/);
});

test("the preview lists the questions Forms finds, with every word escaped", () => {
  const html =
    "<h1>Survey &amp; more</h1><p>1. Would you <b>visit</b> again?</p><p>a) Yes</p><p>b) &lt;No&gt;</p>";
  const shown = formPreview({ html, warnings: [] });
  assert.match(shown.html, /Survey &amp; more/);
  assert.match(shown.html, /Would you visit again\?/);
  assert.match(shown.html, /○ &lt;No&gt;/);
  assert.deepEqual(shown.importWarnings, []);
  assert.ok(
    formPreview({ html: "<p>Just a letter.</p>" }).importWarnings.some((line) =>
      /No questions were found/.test(line),
    ),
  );
});

test("the window reaches imported templates only by id, never by a file path", () => {
  const preload = read("preload.js");
  const start = preload.indexOf("templates: Object.freeze({");
  assert.ok(start > 0);
  assert.doesNotMatch(
    preload.slice(start, preload.indexOf("}),", start)),
    /path|file/i,
  );
});
