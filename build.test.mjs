import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('build emits matching web and Mac bundles with versioned assets', () => {
  // Start without checked-in outputs so missing build steps cannot pass by accident.
  const cwd = mkdtempSync(join(tmpdir(), 'contrail-'));
  try {
    for (const input of ['build.mjs', 'src']) {
      cpSync(new URL(input, import.meta.url), join(cwd, input), { recursive: true });
    }
    execFileSync(process.execPath, ['build.mjs'], { cwd });

    const read = (file) => readFileSync(join(cwd, file), 'utf8');
    const scripts = ['app-data.js', 'main.js', 'runtime3d-data.js', 'view3d.js'];
    for (const file of ['index.html', 'app.css', ...scripts]) {
      const web = read(`docs/${file}`);
      assert.ok(web.length > 0, `empty ${file}`);
      assert.equal(read(`mac-app/web/${file}`), web, `bundle mismatch: ${file}`);
    }
    for (const script of scripts) {
      execFileSync(process.execPath, ['--check', `docs/${script}`], { cwd });
    }

    const html = read('docs/index.html');
    const version = html.match(/src="main\.js\?v=([a-f0-9]{12})"/);
    assert.ok(version, 'missing build ID on main.js');
    for (const file of ['app.css', 'app-data.js']) {
      assert.ok(html.includes(`"${file}?v=${version[1]}"`), `stale build ID on ${file}`);
    }
    const main = read('docs/main.js');
    assert.ok(main.includes(version[1]), 'main.js must use the HTML build ID');
    assert.ok(!main.includes('__CONTRAIL_BUILD_ID__'));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
