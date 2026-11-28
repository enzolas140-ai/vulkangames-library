'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeElf } = require('../nextos-web/elf-analyzer.js');

function makeElf64Arm64() {
  const shstr = Buffer.from('\0.shstrtab\0.dynstr\0.dynsym\0.dynamic\0');
  const dynstr = Buffer.from('\0libc.so\0eglGetDisplay\0android_main\0JNI_OnLoad\0');
  const offLibc = dynstr.indexOf(Buffer.from('libc.so'));
  const offEgl = dynstr.indexOf(Buffer.from('eglGetDisplay'));
  const offAndroidMain = dynstr.indexOf(Buffer.from('android_main'));
  const offJniOnLoad = dynstr.indexOf(Buffer.from('JNI_OnLoad'));

  const shoff = 64;
  const sectionCount = 5;
  const shstrOff = shoff + sectionCount * 64;
  const dynstrOff = shstrOff + shstr.length;
  const dynsymOff = dynstrOff + dynstr.length;
  const dynsymSize = 4 * 24;
  const dynamicOff = dynsymOff + dynsymSize;
  const dynamicSize = 2 * 16;
  const bytes = Buffer.alloc(dynamicOff + dynamicSize);

  // ELF64 little-endian, ET_DYN, EM_AARCH64.
  bytes[0] = 0x7f; bytes[1] = 0x45; bytes[2] = 0x4c; bytes[3] = 0x46;
  bytes[4] = 2; bytes[5] = 1; bytes[6] = 1;
  bytes.writeUInt16LE(3, 16);
  bytes.writeUInt16LE(183, 18);
  bytes.writeUInt32LE(1, 20);
  bytes.writeBigUInt64LE(BigInt(shoff), 40);
  bytes.writeUInt16LE(64, 52);
  bytes.writeUInt16LE(64, 58);
  bytes.writeUInt16LE(sectionCount, 60);
  bytes.writeUInt16LE(1, 62);

  function section(index, nameOffset, type, offset, size, link, entrySize) {
    const at = shoff + index * 64;
    bytes.writeUInt32LE(nameOffset, at);
    bytes.writeUInt32LE(type, at + 4);
    bytes.writeBigUInt64LE(BigInt(offset), at + 24);
    bytes.writeBigUInt64LE(BigInt(size), at + 32);
    bytes.writeUInt32LE(link, at + 40);
    bytes.writeBigUInt64LE(BigInt(entrySize), at + 56);
  }

  const shName = name => shstr.indexOf(Buffer.from(name));
  section(1, shName('.shstrtab'), 3, shstrOff, shstr.length, 0, 0);
  section(2, shName('.dynstr'), 3, dynstrOff, dynstr.length, 0, 0);
  section(3, shName('.dynsym'), 11, dynsymOff, dynsymSize, 2, 24);
  section(4, shName('.dynamic'), 6, dynamicOff, dynamicSize, 2, 16);

  shstr.copy(bytes, shstrOff);
  dynstr.copy(bytes, dynstrOff);

  function symbol(index, nameOffset, sectionIndex) {
    const at = dynsymOff + index * 24;
    bytes.writeUInt32LE(nameOffset, at);
    bytes[at + 4] = 0x12; // STB_GLOBAL | STT_FUNC
    bytes.writeUInt16LE(sectionIndex, at + 6);
  }
  symbol(1, offEgl, 0);           // Undefined EGL import.
  symbol(2, offAndroidMain, 1);   // Defined NativeActivity entry.
  symbol(3, offJniOnLoad, 1);     // Defined JNI entry.

  bytes.writeBigInt64LE(1n, dynamicOff); // DT_NEEDED
  bytes.writeBigUInt64LE(BigInt(offLibc), dynamicOff + 8);
  bytes.writeBigInt64LE(0n, dynamicOff + 16); // DT_NULL

  return bytes;
}

test('analyzes AArch64 ELF imports, exports and DT_NEEDED', () => {
  const result = analyzeElf(new Uint8Array(makeElf64Arm64()), 'libgame.so');
  assert.equal(result.valid, true);
  assert.equal(result.abi, 'arm64-v8a');
  assert.equal(result.type, 'ET_DYN');
  assert.deepEqual(result.needed, ['libc.so']);
  assert.ok(result.imports.includes('eglGetDisplay'));
  assert.ok(result.exports.includes('android_main'));
  assert.ok(result.exports.includes('JNI_OnLoad'));
  assert.equal(result.nativeActivity, true);
  assert.equal(result.jniOnLoad, true);
  assert.equal(result.categories.EGL, 1);
});

test('rejects non-ELF input', () => {
  const result = analyzeElf(new Uint8Array([1, 2, 3, 4]), 'not-elf.bin');
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'Não é ELF.');
});

test('identifies a non-AArch64 ELF without treating it as a port candidate', () => {
  const bytes = makeElf64Arm64();
  bytes.writeUInt16LE(62, 18); // EM_X86_64
  const result = analyzeElf(new Uint8Array(bytes), 'libx86.so');
  assert.equal(result.valid, false);
  assert.equal(result.abi, 'outra');
});
