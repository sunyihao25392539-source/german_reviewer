import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('adapters depend on core, and the UI is the only DOM layer', () => {
  const sync = fs.readFileSync(new URL('../adapters/sync.js', import.meta.url), 'utf8');
  const storage = fs.readFileSync(new URL('../adapters/storage.js', import.meta.url), 'utf8');
  assert.match(sync, /from '\.\.\/core\/round\.js'/);
  assert.doesNotMatch(storage, /\bdocument\b/);
  const ui = fs.readFileSync(new URL('../ui/app.js', import.meta.url), 'utf8');
  assert.match(ui, /createLocalStorageAdapter/);
  assert.match(ui, /createGitHubSync/);
  assert.match(ui, /from '\.\.\/core\/quiz\.js'/);
  const config = fs.readFileSync(new URL('../adapters/config.js', import.meta.url), 'utf8');
  assert.doesNotMatch(config, /\bdocument\b/);
  assert.match(ui, /createScopedStorage/);
});
