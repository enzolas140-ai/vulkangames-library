const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('index.html', 'utf8');
const inline = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1])
  .find(script => /const CORE=/.test(script));
assert.ok(inline, 'inline application script exists');

test('application JavaScript parses', () => {
  assert.doesNotThrow(() => new vm.Script(inline));
});

test('all eight systems use documented EmulatorJS system identifiers', () => {
  const match = inline.match(/const CORE=(\{[^\n]+\});/);
  assert.ok(match, 'CORE map exists');
  const core = vm.runInNewContext('(' + match[1] + ')');
  assert.deepEqual({ ...core }, {
    gb: 'gb', gbc: 'gb', gba: 'gba', nes: 'nes',
    snes: 'snes', megadrive: 'segaMD', psx: 'psx', nds: 'nds'
  });
});

test('game IDs are numeric and stable', () => {
  const match = inline.match(/function stableGameId\(system,title\)\{[^\n]+/);
  assert.ok(match, 'stableGameId exists');
  const fn = vm.runInNewContext('(' + match[0].replace('function stableGameId', 'function') + ')');
  assert.equal(typeof fn('gba', 'Homebrew test'), 'number');
  assert.equal(fn('gba', 'Homebrew test'), fn('gba', 'Homebrew test'));
  assert.notEqual(fn('gba', 'Homebrew test'), fn('psx', 'Homebrew test'));
});

test('local archives and multi-file CUE/CCD/M3U import are supported', () => {
  assert.match(html, /id="romFile"[^>]*multiple/);
  assert.match(inline, /type==='cue'/);
  assert.match(inline, /\['cue','ccd','m3u'\]\.includes\(ext\(name\)\)/);
  assert.match(inline, /generateAsync\(\{type:'blob'\}\)/);
  assert.match(inline, /Arquivo referenciado pelo/);
});

test('PlayStation CHD selects the CHD-capable core and checks WebGL 2', () => {
  assert.match(inline, /format==='chd'\?'mednafen_psx_hw':CORE\[system\]/);
  assert.match(inline, /WebGL 2 neste pacote/);
});

test('BIOS selection accepts multiple files and ZIP packs', () => {
  assert.match(html, /id="biosFile"[^>]*multiple/);
  assert.match(inline, /biosUrl=URL\.createObjectURL\(f\)/);
  assert.match(inline, /files\.forEach\(x=>zip\.file\(x\.name,x\)\)/);
});

test('emulator shutdown and browser diagnostics are wired', () => {
  assert.match(inline, /EJS_terminate/);
  assert.match(inline, /window\.EJS_gameID=stableGameId\(system,title\)/);
  assert.match(inline, /function diagnostics\(\)/);
  assert.match(inline, /function scanGamepads\(\)/);
  assert.match(inline, /function testAudio\(\)/);
  assert.match(inline, /getGamepads/);
});
