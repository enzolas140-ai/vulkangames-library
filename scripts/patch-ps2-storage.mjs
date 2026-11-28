import fs from 'node:fs';

const path = 'emulators/ps2/app.js';
let source = fs.readFileSync(path, 'utf8');

function replaceExactly(oldText, newText, label) {
  const first = source.indexOf(oldText);
  if (first < 0) throw new Error('Patch point not found: ' + label);
  if (source.indexOf(oldText, first + oldText.length) >= 0)
    throw new Error('Patch point is not unique: ' + label);
  source = source.slice(0, first) + newText + source.slice(first + oldText.length);
}

function replaceFirst(oldText, newText, label) {
  const first = source.indexOf(oldText);
  if (first < 0) throw new Error('Patch point not found: ' + label);
  source = source.slice(0, first) + newText + source.slice(first + oldText.length);
}

function replaceAfter(marker, oldText, newText, label) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error('Patch section not found: ' + label);
  const index = source.indexOf(oldText, start);
  if (index < 0) throw new Error('Patch point not found: ' + label);
  source = source.slice(0, index) + newText + source.slice(index + oldText.length);
}

replaceExactly(
  "const SOURCE_URL = 'https://github.com/TabStationToo/TabStationToo';",
  "const SOURCE_URL = 'https://github.com/TabStationToo/TabStationToo';\n\tconst STORAGE_ORIGIN = 'https://vulkangames-roms.enzolas140.workers.dev';\n\tconst DEFAULT_BIOS_URL = STORAGE_ORIGIN + '/bios/scph77001-us.bin';",
  'storage constants'
);

replaceExactly(
  'async function loadBiosFromUrl(param) {',
  'async function loadBiosFromUrl(param, autoBoot = true) {',
  'BIOS loader signature'
);

replaceFirst(
  'if (url.origin !== location.origin) {',
  "if (url.origin !== location.origin && !(url.origin === STORAGE_ORIGIN && url.pathname.startsWith('/bios/'))) {",
  'allow storage BIOS URL'
);

replaceAfter(
  'async function loadBiosFromUrl(param, autoBoot = true)',
  'page.autoBoot = true;',
  'page.autoBoot = !!autoBoot;',
  'BIOS auto boot control'
);

replaceAfter(
  'async function loadBiosFromUrl(param, autoBoot = true)',
  "const response = await fetch(url.href, { credentials: 'same-origin', cache: 'no-store' });",
  "const response = await fetch(url.href, { credentials: url.origin === location.origin ? 'same-origin' : 'omit', cache: 'no-store' });",
  'BIOS fetch credentials'
);

replaceFirst(
  'if (url.origin !== location.origin) {',
  "if (url.origin !== location.origin && !(url.origin === STORAGE_ORIGIN && url.pathname.startsWith('/file/'))) {",
  'allow storage disc URL'
);

replaceExactly(
  "const biosParam = params.get('bios');",
  "const biosParam = params.get('bios') || DEFAULT_BIOS_URL;",
  'default BIOS URL'
);

replaceExactly(
  'loadBiosFromUrl(biosParam);',
  "loadBiosFromUrl(biosParam, params.has('bios') || !!discParam);",
  'default BIOS should not boot by itself'
);

fs.writeFileSync(path, source);
console.log('Patched TabStationToo for the VulkanGames B2 BIOS and disc gateway.');
