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

replaceExactly(
  "const SOURCE_URL = 'https://github.com/TabStationToo/TabStationToo';",
  "const SOURCE_URL = 'https://github.com/TabStationToo/TabStationToo';\n\tconst STORAGE_ORIGIN = 'https://vulkangames-roms.enzolas140.workers.dev';\n\tconst DEFAULT_BIOS_URL = `${STORAGE_ORIGIN}/bios/scph77001-us.bin`;",
  'storage constants'
);

replaceExactly(
  'async function loadBiosFromUrl(param) {',
  'async function loadBiosFromUrl(param, autoBoot = true) {',
  'BIOS loader signature'
);

replaceExactly(
  `if (url.origin !== location.origin) {
\t\t\tshowError(COPY.otherOrigin);
\t\t\tpageLog(`Refusing to fetch a BIOS from another origin: ${url.href}`, 'warn');
\t\t\trender();
\t\t\treturn;
\t\t}`,
  `if (url.origin !== location.origin && !(url.origin === STORAGE_ORIGIN && url.pathname.startsWith('/bios/'))) {
\t\t\tshowError(COPY.otherOrigin);
\t\t\tpageLog(`Refusing to fetch a BIOS from another origin: ${url.href}`, 'warn');
\t\t\trender();
\t\t\treturn;
\t\t}`,
  'allow storage BIOS URL'
);

replaceExactly(
  'page.autoBoot = true;\n\t\trender();\n\t\tpageLog(`Fetching BIOS from ${url.pathname}`);',
  'page.autoBoot = !!autoBoot;\n\t\trender();\n\t\tpageLog(`Fetching BIOS from ${url.pathname}`);',
  'BIOS auto boot control'
);

replaceExactly(
  "const response = await fetch(url.href, { credentials: 'same-origin', cache: 'no-store' });",
  "const response = await fetch(url.href, { credentials: url.origin === location.origin ? 'same-origin' : 'omit', cache: 'no-store' });",
  'BIOS fetch credentials'
);

replaceExactly(
  `if (url.origin !== location.origin) {
\t\t\tdisc.urlPending = false;
\t\t\tpage.autoBoot = false;
\t\t\tdiscError(DISC_COPY.otherOrigin);
\t\t\treturn;
\t\t}`,
  `if (url.origin !== location.origin && !(url.origin === STORAGE_ORIGIN && url.pathname.startsWith('/file/'))) {
\t\t\tdisc.urlPending = false;
\t\t\tpage.autoBoot = false;
\t\t\tdiscError(DISC_COPY.otherOrigin);
\t\t\treturn;
\t\t}`,
  'allow storage disc URL'
);

replaceExactly(
  "const biosParam = params.get('bios');",
  "const biosParam = params.get('bios') || DEFAULT_BIOS_URL;",
  'default BIOS URL'
);

replaceExactly(
  'loadBiosFromUrl(biosParam);',
  'loadBiosFromUrl(biosParam, params.has(\'bios\') || !!discParam);',
  'default BIOS should not boot by itself'
);

fs.writeFileSync(path, source);
console.log('Patched TabStationToo for the VulkanGames B2 BIOS and disc gateway.');
