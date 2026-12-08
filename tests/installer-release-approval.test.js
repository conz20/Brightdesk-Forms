'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.join(__dirname, '..', '.github', 'workflows', 'product-installers.yml'),
  'utf8'
);

test('installer builds and releases require owner approval from main', () => {
  assert.match(workflow, /build_installers:[\s\S]*?default:\s*false/);
  const build = workflow.match(/^  build:[\s\S]*?(?=^  publish:)/m)?.[0];
  const publish = workflow.match(/^  publish:[\s\S]*$/m)?.[0];
  assert.ok(build);
  assert.ok(publish);
  for (const condition of [
    "github.event_name == 'workflow_dispatch'",
    "github.ref == 'refs/heads/main'",
    'github.actor == github.repository_owner',
    'inputs.build_installers == true'
  ]) assert.ok(build.includes(condition));
  for (const condition of [
    "github.event_name == 'workflow_dispatch'",
    "github.ref == 'refs/heads/main'",
    'github.actor == github.repository_owner',
    'inputs.build_installers == true',
    'inputs.publish_release == true'
  ]) assert.ok(publish.includes(condition));
  assert.match(publish, /permissions:\s*\n\s+contents: write/);
});

test('test and build checkouts do not persist write-capable credentials', () => {
  const lines = workflow.split('\n');
  const indices = lines.map((line, index) => line.startsWith('      - uses: actions/checkout@') ? index : -1).filter(index => index >= 0);
  assert.ok(indices.length >= 2);
  for (const index of indices) {
    assert.match(lines.slice(index, index + 5).join('\n'), /persist-credentials:\s*false/);
  }
});
