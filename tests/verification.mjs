import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { isSupportedCompilerVersion, parseCompilerVersion } from '../scripts/toolchain-version.mjs';

test('official stable and release-candidate compiler versions meet the minimum', () => {
  const official = 'moon 0.1.20261126 (example 2026-11-26) ~/.moon/bin/moon\n'
    + 'moonc v1.0.0-rc1+3c0520448 (2026-11-26)\n'
    + 'moonrun 0.1.20261126 (example 2026-11-26) ~/.moon/bin/moonrun\n';
  assert.deepEqual(parseCompilerVersion(official), {
    version: '1.0.0-rc1+3c0520448', major: 1, minor: 0, patch: 0,
    prerelease: 'rc1', build: '3c0520448',
  });
  for (const output of [official, official.replaceAll('\n', '\r\n'),
    'moonc v0.10.22+124d61d05 (2026-11-19)', 'moonc 0.10.22',
    'moonc v0.10.23-alpha.1+build.001', 'moonc v1.0.0-rc.1+build-metadata.1',
    'moonc v1.0.0', 'moonc v2.0.0-beta']) {
    assert.equal(isSupportedCompilerVersion(output), true, output);
  }
});

test('older compiler versions and prereleases of the minimum remain unsupported', () => {
  for (const token of ['0.9.99', '0.10.16', '0.10.21+hash', '0.10.22-rc1',
    '0.10.22-rc.1+hash', '0.0.0']) {
    const output = `moonc v${token} (2026-11-26)`;
    assert.notEqual(parseCompilerVersion(output), null, output);
    assert.equal(isSupportedCompilerVersion(output), false, output);
  }
});

test('malformed or ambiguous compiler version output is rejected', () => {
  for (const output of ['', undefined, 'moon 1.0.0', 'moonc', 'moonc v1.0',
    'moonc v01.0.0', 'moonc v1.00.0', 'moonc v1.0.00', 'moonc v1.0.0-',
    'moonc v1.0.0+', 'moonc v1.0.0-rc..1', 'moonc v1.0.0-01',
    'moonc v1.0.0-rc.01+hash', 'moonc v1.0.0+hash..1', 'moonc v1.0.0+hash!',
    'moonc v1.0.0_suffix', 'moonc v9007199254740992.0.0',
    'moonc v1.0.0\nmoonc v0.10.22']) {
    assert.equal(parseCompilerVersion(output), null, String(output));
    assert.equal(isSupportedCompilerVersion(output), false, String(output));
  }
});

test('missing toolchain replaces stale passed evidence with this failed run', () => {
  const root=mkdtempSync(join(tmpdir(),'moonpathspec-verification-'));
  try {
    mkdirSync(join(root,'scripts'));
    mkdirSync(join(root,'evidence/local'),{recursive:true});
    copyFileSync(new URL('../scripts/verify.mjs',import.meta.url),join(root,'scripts/verify.mjs'));
    copyFileSync(new URL('../scripts/toolchain-version.mjs',import.meta.url),join(root,'scripts/toolchain-version.mjs'));
    writeFileSync(join(root,'evidence/local/verification.json'),JSON.stringify({passed:true,status:'passed',run_id:'old'}));
    const result=spawnSync(process.execPath,['scripts/verify.mjs'],{cwd:root,encoding:'utf8',timeout:30000,
      env:{...process.env,MOONPATHSPEC_MOON:join(root,'absent-moon')}});
    assert.equal(result.status,2);
    const record=JSON.parse(readFileSync(join(root,'evidence/local/verification.json'),'utf8'));
    assert.equal(record.passed,false);
    assert.equal(record.status,'failed');
    assert.notEqual(record.run_id,'old');
    assert.equal(record.steps[0].step,'toolchain version');
    assert.equal(record.steps[0].exit_code,2);
    assert.ok(Date.parse(record.started_at));
  } finally { rmSync(root,{recursive:true,force:true}); }
});
