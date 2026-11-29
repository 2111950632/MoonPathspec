import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, openSync, ftruncateSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readText, MAX_INPUT_BYTES } from '../io.mjs';
const root = dirname(dirname(fileURLToPath(import.meta.url)));

function temporary(action) {
  const directory = mkdtempSync(join(tmpdir(), 'moonpathspec-io-'));
  try { action(join(directory, 'input')); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

test('UTF-8 character split across read chunks is preserved', () => temporary(path => {
  const text = 'a'.repeat(65535) + '猫\r\nb';
  writeFileSync(path, text);
  assert.equal(readText(path), text);
}));

test('UTF-8 path input preserves a leading U+FEFF filename character', () => temporary(path => {
  const text = '\uFEFFfirst.txt\nsecond.txt\n';
  writeFileSync(path, text);
  assert.equal(readText(path), text);
  for (const stdin of [false, true]) {
    for (const separator of ['\n', '\0']) {
      const input = `\uFEFFfirst.txt${separator}second.txt${separator}`;
      writeFileSync(path, input);
      const result = spawnSync(process.execPath, ['cli.mjs', '--json', '--paths', stdin ? '-' : path,
        ...(separator === '\0' ? ['--null-input'] : []), '--', '\uFEFFfirst.txt'], {
        cwd: root, input: stdin ? input : undefined, encoding: 'utf8', timeout: 30000,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).selected, ['\uFEFFfirst.txt']);
    }
  }
}));

test('JSON inputs explicitly accept one leading BOM without changing string contents', () => temporary(path => {
  const request = { patterns: [':(attr:tag)\uFEFFfirst.txt'], paths: ['\uFEFFfirst.txt'] };
  const attributes = `${path}-attributes`;
  const limits = `${path}-limits`;
  writeFileSync(path, '\uFEFF' + JSON.stringify(request));
  writeFileSync(attributes, '\uFEFF' + JSON.stringify({ '\uFEFFfirst.txt': { tag: true } }));
  writeFileSync(limits, '\uFEFF' + JSON.stringify({ max_paths: 1 }));
  try {
    for (const stdin of [false, true]) {
      const result = spawnSync(process.execPath, ['cli.mjs', '--json', '--input', stdin ? '-' : path,
        '--attributes', attributes, '--limits', limits], {
        cwd: root, input: stdin ? '\uFEFF' + JSON.stringify(request) : undefined,
        encoding: 'utf8', timeout: 30000,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).selected, ['\uFEFFfirst.txt']);
    }
    const invalid = spawnSync(process.execPath, ['cli.mjs', '--json', '--input', '-'], {
      cwd: root, input: '\uFEFF\uFEFF{}', encoding: 'utf8', timeout: 30000,
    });
    assert.equal(invalid.status, 2);
    assert.equal(JSON.parse(invalid.stdout).error.code, 'host_error');
  } finally {
    rmSync(attributes, { force: true });
    rmSync(limits, { force: true });
  }
}));

test('exactly 16 MiB is accepted and one extra byte is rejected', () => temporary(path => {
  writeFileSync(path, 'a'.repeat(MAX_INPUT_BYTES));
  assert.equal(readText(path).length, MAX_INPUT_BYTES);
  writeFileSync(path, 'a'.repeat(MAX_INPUT_BYTES + 1));
  assert.throws(() => readText(path), /exceeds 16 MiB/);
}));

test('large sparse input fails with a bounded read and structured CLI error', () => temporary(path => {
  const fd = openSync(path, 'w');
  try { ftruncateSync(fd, 128 * 1024 * 1024); } finally { closeSync(fd); }
  const result = spawnSync(process.execPath, ['cli.mjs', '--json', '--input', path], {
    cwd: root, encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 2, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.equal(response.error.code, 'host_error');
  assert.match(response.error.message, /exceeds 16 MiB/);
  assert.deepEqual(response.selected, []);
}));

test('oversize stdin is rejected using the same byte limit', () => {
  const result = spawnSync(process.execPath, ['cli.mjs', '--json', '--input', '-'], {
    cwd: root, input: Buffer.alloc(MAX_INPUT_BYTES + 1, 0x20), encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 2, result.stderr);
  assert.match(JSON.parse(result.stdout).error.message, /exceeds 16 MiB/);
});

test('invalid UTF-8 at a chunk boundary is rejected', () => temporary(path => {
  writeFileSync(path, Buffer.concat([Buffer.alloc(65535, 0x61), Buffer.from([0xe7, 0x8c])]));
  assert.throws(() => readText(path), /encoded data|encoding/i);
}));

test('empty file reads cleanly after an earlier oversized failure', () => temporary(path => {
  writeFileSync(path, Buffer.alloc(MAX_INPUT_BYTES + 1));
  assert.throws(() => readText(path), /exceeds/);
  writeFileSync(path, '');
  assert.equal(readText(path), '');
}));

test('request bridge uses bounded UTF-8 input and explicit single-BOM handling', () => {
  const request = { patterns: ['\uFEFFfirst.txt'], paths: ['\uFEFFfirst.txt'] };
  const run = input => spawnSync(process.execPath, ['scripts/request.mjs'], {
    cwd: root, input, encoding: 'utf8', timeout: 30000,
  });
  const valid = run('\uFEFF' + JSON.stringify(request));
  assert.equal(valid.status, 0, valid.stderr);
  assert.deepEqual(JSON.parse(valid.stdout).selected, ['\uFEFFfirst.txt']);
  for (const [input, message] of [['\uFEFF\uFEFF{}', null], [Buffer.from([0xff]), null],
    [Buffer.alloc(MAX_INPUT_BYTES + 1, 0x20), /exceeds 16 MiB/]]) {
    const invalid = run(input);
    assert.equal(invalid.status, 2, invalid.stderr);
    const response = JSON.parse(invalid.stdout);
    assert.equal(response.error.code, 'host_error');
    assert.deepEqual(response.selected, []);
    if (message) assert.match(response.error.message, message);
  }
});

test('stdout write failures use exit 2 for results, help, version and request bridge', () => temporary(path => {
  writeFileSync(path, 'read only descriptor');
  const fd = openSync(path, 'r');
  try {
    for (const args of [['--path', 'a'], ['--json', '--path', 'a'], ['--help'], ['--version']]) {
      const result = spawnSync(process.execPath, ['cli.mjs', ...args], {
        cwd: root, encoding: 'utf8', stdio: ['pipe', fd, 'pipe'], timeout: 30000,
      });
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /Cannot write stdout/);
      assert.doesNotMatch(result.stderr, /Unhandled 'error'|node:events/);
    }
    const bridge = spawnSync(process.execPath, ['scripts/request.mjs'], {
      cwd: root, input: '{"patterns":[],"paths":[]}', encoding: 'utf8',
      stdio: ['pipe', fd, 'pipe'], timeout: 30000,
    });
    assert.equal(bridge.status, 2, bridge.stderr);
    assert.match(bridge.stderr, /Cannot write stdout/);
    assert.doesNotMatch(bridge.stderr, /Unhandled 'error'|node:events/);
    const stderrFailure = spawnSync(process.execPath, ['cli.mjs', '--unknown'], {
      cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', fd], timeout: 30000,
    });
    assert.equal(stderrFailure.status, 2);
  } finally { closeSync(fd); }
}));
