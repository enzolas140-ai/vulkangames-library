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

test('all nine systems use documented EmulatorJS system identifiers', () => {
  const match = inline.match(/const CORE=(\{[^\n]+\});/);
  assert.ok(match, 'CORE map exists');
  const core = vm.runInNewContext('(' + match[1] + ')');
  assert.deepEqual({ ...core }, {
    gb: 'gb', gbc: 'gb', gba: 'gba', nes: 'nes',
    snes: 'snes', megadrive: 'segaMD', psx: 'psx', psp: 'psp', nds: 'nds'
  });
});

test('PSP uses PPSSPP threads and requests browser isolation before launching', () => {
  assert.match(html, /data-system="psp"/);
  assert.match(inline, /window\.EJS_threads=system==='psp'/);
  assert.match(inline, /params\.set\('isolatePsp','1'\)/);
  assert.match(inline, /function resumePspLaunch\(\)/);
  assert.match(html, /isolatePsp/);
});

test('game IDs are numeric and stable', () => {
  const match = inline.match(/function stableGameId\(system,title\)\{[^\n]+/);
  assert.ok(match, 'stableGameId exists');
  const fn = vm.runInNewContext('(' + match[0].replace('function stableGameId', 'function') + ')');
  assert.equal(typeof fn('gba', 'Homebrew test'), 'number');
  assert.equal(fn('gba', 'Homebrew test'), fn('gba', 'Homebrew test'));
  assert.notEqual(fn('gba', 'Homebrew test'), fn('psx', 'Homebrew test'));
});

test('homepage exposes the game catalog without a local ROM upload control', () => {
  assert.doesNotMatch(html, /id="romFile"/);
  assert.doesNotMatch(html, /CARREGAR PORTS|Abrir ROM \/ ZIP|Cadastrar jogos autorizados/);
});

test('ULTRAKILL canvas scales responsively while preserving its 16:9 aspect ratio', () => {
  const unity = fs.readFileSync('serverbuild/index.html', 'utf8');
  assert.match(unity, /name="viewport"/);
  assert.match(unity, /width:min\(100vw,177\.7778vh\)/);
  assert.match(unity, /height:min\(100vh,56\.25vw\)/);
  assert.match(unity, /matchWebGLToCanvasSize: true/);
});

test('player has fullscreen and universal touch controls for embedded and emulator games', () => {
  assert.match(html, /id="fullscreenGame"/);
  assert.match(html, /id="toggleTouchControls"/);
  assert.match(html, /id="touchControls"/);
  assert.match(inline, /function configureTouchControls\(kind,title\)/);
  assert.match(inline, /requestFullscreen/);
  assert.match(inline, /button\.dataset\.key=binding/);
  assert.ok(inline.includes("button.dataset.mouse=binding.split(':')[1]"));
  assert.match(inline, /window\.EJS_browserMode=.*?'mobile':'desktop'/);
  assert.match(inline, /ownMobileControls/);
  assert.match(inline, /setTouchControls\(coarse&&kind!=='emulator'&&!ownMobileControls\)/);
  assert.ok(inline.includes("if(/vulkanfps/i.test(title||''))setTouchControls(false)"));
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
