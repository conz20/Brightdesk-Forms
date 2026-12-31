"use strict";
// The right-click menu of a question card: Copy question, Delete question, Move up and Move down.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) =>
  fs.readFileSync(path.join(root, ...name.split("/")), "utf8");
const cards = read("src/forms-cards.js");
const spelling = read("src/spelling-menu.js");
const css = read("src/forms-window.css");
const readme = read("README.md");
const start = cards.indexOf("function questionChoices");
const choices = cards.slice(start, cards.indexOf("function card(", start));

test("the choices use the same service actions as the question tools", () => {
  assert.match(
    choices,
    /caption: 'Copy question', run: \(\) => ui\.change\(\(api, current\) => api\.copyQuestion\(current, id\)\)/,
  );
  assert.match(
    choices,
    /window\.confirm\(what\)\) ui\.change\(\(api, current\) => api\.deleteQuestion\(current, id\)\)/,
  );
  assert.match(choices, /api\.moveQuestion\(current, id, by\)/);
});

test("Move up and Move down only show where the question can move", () => {
  assert.match(
    choices,
    /index > 0 \? \[\{ caption: 'Move up', run: step\(-1\) \}\]/,
  );
  assert.match(
    choices,
    /index < form\.questions\.length - 1 \? \[\{ caption: 'Move down', run: step\(1\) \}\]/,
  );
});

test("each card offers its choices, and opens them alone outside its text boxes", () => {
  assert.match(
    cards,
    /box\.questionChoices = \(\) => questionChoices\(question, index\)/,
  );
  assert.match(
    cards,
    /box\.addEventListener\('contextmenu', event => \{\s*if \(event\.target\.closest\('input, textarea, select, \[contenteditable="true"\]'\)\) return;\s*event\.preventDefault\(\);/,
  );
  assert.match(cards, /left: event\.clientX, bottom: event\.clientY/);
  assert.match(cards, /'forms-question-menu'/);
});

test("in a text box of a question the choices follow Cut, Copy and Paste after a line", () => {
  assert.match(
    spelling,
    /document\.elementFromPoint\(x, y\)\?\.closest\("\.forms-question-card"\)/,
  );
  assert.match(spelling, /line\.className = "bd-menu-divider"/);
  assert.ok(
    spelling.indexOf('["Paste", "paste"]') <
      spelling.indexOf("questionChoices"),
    "after Paste",
  );
  assert.match(css, /^html\.bd-forms \.bd-menu \.bd-menu-divider \{/m);
});

test("every word of the menu is in every window-words file", () => {
  const dir = path.join(root, "src", "window-words");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
  assert.ok(files.length >= 51, `${files.length} window-words files`);
  for (const name of files) {
    const words = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    for (const phrase of [
      "Copy question",
      "Delete question",
      "Move up",
      "Move down",
    ])
      assert.ok(
        typeof words[phrase] === "string" && words[phrase].trim(),
        `${name}: ${phrase}`,
      );
  }
});

test("the README describes the menu", () => {
  assert.match(readme, /\*\*Right-click a question\*\*/);
});
