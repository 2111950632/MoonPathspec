import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync, appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
function run(script) {
  return spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', timeout: 30000 });
}
function packageFiles() {
  const result = run('scripts/package.mjs');
  assert.equal(result.status, 0, result.stderr);
}

test('distribution rejects extra or tampered files and rebuilding restores a clean package', () => {
  packageFiles();
  try {
    assert.equal(run('scripts/check-dist.mjs').status, 0);
    const stale = new URL('../dist/stale.txt', import.meta.url);
    writeFileSync(stale, 'old build data');
    assert.notEqual(run('scripts/check-dist.mjs').status, 0);
    packageFiles();
    assert.equal(existsSync(stale), false);
    appendFileSync(new URL('../dist/host.mjs', import.meta.url), '\n// changed after packaging\n');
    assert.notEqual(run('scripts/check-dist.mjs').status, 0);
  } finally {
    packageFiles();
  }
  assert.equal(run('scripts/check-dist.mjs').status, 0);
});

test('distribution retains upstream notices even if a rewritten manifest omits them', () => {
  packageFiles();
  const notice = new URL('../dist/MOONBIT_CORE_NOTICE', import.meta.url);
  const manifestPath = new URL('../dist/manifest.json', import.meta.url);
  try {
    assert.deepEqual(readFileSync(notice), readFileSync(new URL('../MOONBIT_CORE_NOTICE', import.meta.url)));
    rmSync(notice);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    delete manifest.files.MOONBIT_CORE_NOTICE;
    writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.notEqual(run('scripts/check-dist.mjs').status, 0, 'Removing the notice and its manifest entry must fail');
    packageFiles();
    appendFileSync(notice, '\nchanged notice\n');
    const rewritten = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const changed = readFileSync(notice);
    rewritten.files.MOONBIT_CORE_NOTICE.bytes = changed.length;
    // A self-consistent inventory cannot authorize changing the upstream notice.
    rewritten.files.MOONBIT_CORE_NOTICE.sha256 = createHash('sha256').update(changed).digest('hex');
    writeFileSync(manifestPath, JSON.stringify(rewritten));
    assert.notEqual(run('scripts/check-dist.mjs').status, 0, 'Rewriting the notice and its checksum must fail');
  } finally {
    packageFiles();
  }
  assert.equal(run('scripts/check-dist.mjs').status, 0);
});
