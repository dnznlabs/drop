/* The widget's budget is a gate on every build (M02 criterion 7): a widget that has grown past
   10,240 bytes stops the build that would upload it, with exit 1 and the overage named.

   The build runs on a copy of `app/` in a temporary directory, so nothing here touches the real
   `app/dist`. The widget is built before anything that needs a broadcast log, so the copy needs
   none: the refusal is the first thing it can say. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('the build refuses a widget over 10,240 bytes and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'drop-build-'));
  try {
    const app = join(dir, 'app');
    cpSync(join(root, 'app'), app, { recursive: true, filter: p => !p.includes(join('app', 'dist')) && !p.includes(join('app', 'chain')) });
    const w = join(app, 'src/widget.js');
    /* A string literal the minifier keeps: a comment pad would be stripped and prove nothing. */
    writeFileSync(w, readFileSync(w, 'utf8').replace("'use strict';", `'use strict';\nvar PAD='${'x'.repeat(10240)}';`));

    const r = spawnSync(process.execPath, [join(app, 'build.mjs'), '--chain', '31337'], { encoding: 'utf8' });

    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /the widget is \d+ bytes, \d+ over the 10240-byte budget/);
    assert.equal(existsSync(join(app, 'dist')), false, 'a refused build wrote app/dist');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
