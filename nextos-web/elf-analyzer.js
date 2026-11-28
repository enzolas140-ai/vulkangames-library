(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NextOSElfAnalyzer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function safeText(bytes, off) {
    let end = off;
    while (end < bytes.length && bytes[end] !== 0) end++;
    return new TextDecoder().decode(bytes.subarray(off, end));
  }

  function analyzeElf(bytes, path) {
    const fail = reason => ({
      path, valid: false, reason, abi: 'não reconhecida', needed: [],
      imports: [], exports: [], categories: {}, nativeActivity: false,
      jniOnLoad: false, javaExports: []
    });
    try {
      if (!bytes || bytes.length < 64 || bytes[0] !== 0x7f ||
          bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
        return fail('Não é ELF.');
      }
      const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (bytes[4] !== 2) return fail('ELF não é 64-bit.');
      if (bytes[5] !== 1) return fail('ELF não é little-endian.');
      const machine = d.getUint16(18, true);
      const type = d.getUint16(16, true);
      if (machine !== 183) {
        return Object.assign(fail('Arquitetura ELF não é AArch64 (e_machine=' + machine + ').'), { abi: 'outra', type });
      }
      const shoff = Number(d.getBigUint64(40, true));
      const shentsize = d.getUint16(58, true);
      const shnum = d.getUint16(60, true);
      const shstrndx = d.getUint16(62, true);
      if (!Number.isSafeInteger(shoff) || shentsize < 64 || shnum === 0 ||
          shoff + shentsize * shnum > bytes.length) {
        return Object.assign(fail('Tabela de seções ausente ou inválida; não foi possível enumerar símbolos.'), { abi: 'arm64-v8a', type });
      }
      const sections = [];
      for (let i = 0; i < shnum; i++) {
        const o = shoff + i * shentsize;
        sections.push({
          nameOff: d.getUint32(o, true),
          type: d.getUint32(o + 4, true),
          addr: Number(d.getBigUint64(o + 16, true)),
          offset: Number(d.getBigUint64(o + 24, true)),
          size: Number(d.getBigUint64(o + 32, true)),
          link: d.getUint32(o + 40, true),
          entsize: Number(d.getBigUint64(o + 56, true))
        });
      }
      const shstr = sections[shstrndx];
      if (!shstr || shstr.offset + shstr.size > bytes.length) return fail('String table de seções inválida.');
      for (const section of sections) {
        if (section.nameOff >= shstr.size) return fail('Nome de seção fora da string table.');
        section.name = safeText(bytes, shstr.offset + section.nameOff);
      }

      const imports = [], exports = [], needed = [];
      for (const section of sections) {
        if (section.type === 11 && section.link < sections.length) {
          const strings = sections[section.link];
          const ent = section.entsize || 24;
          if (strings.offset + strings.size > bytes.length ||
              section.offset + section.size > bytes.length || ent < 24) continue;
          for (let o = section.offset; o + 24 <= section.offset + section.size; o += ent) {
            const nameOff = d.getUint32(o, true);
            const shndx = d.getUint16(o + 6, true);
            if (nameOff >= strings.size) continue;
            const name = safeText(bytes, strings.offset + nameOff);
            if (!name) continue;
            if (shndx === 0) imports.push(name);
            else exports.push(name);
          }
        }
        if (section.type === 6 && section.link < sections.length) {
          const strings = sections[section.link];
          const ent = section.entsize || 16;
          if (strings.offset + strings.size > bytes.length ||
              section.offset + section.size > bytes.length || ent < 16) continue;
          for (let o = section.offset; o + 16 <= section.offset + section.size; o += ent) {
            const tag = Number(d.getBigInt64(o, true));
            const value = Number(d.getBigUint64(o + 8, true));
            if (tag === 0) break;
            if (tag === 1 && value < strings.size) needed.push(safeText(bytes, strings.offset + value));
          }
        }
      }
      const unique = values => [...new Set(values)].sort();
      const importNames = unique(imports);
      const exportNames = unique(exports);
      const neededNames = unique(needed);
      const rules = [
        ['JNI', /^(JNI_|Java_|_JNIEnv_)/],
        ['Android Native', /^(ANative|A[A-Z]|android_app_|android_main$)/],
        ['Android Log', /^__android_log_/],
        ['EGL', /^egl[A-Z_]/],
        ['OpenGL ES', /^gl[A-Z]/],
        ['OpenSL ES', /^(sl[A-Z_]|SL_)/],
        ['pthread / sem', /^(pthread_|sem_)/],
        ['ARM ABI', /^(__aeabi_|__gnu_|__stack_chk_)/],
        ['C++ ABI', /^(__cxa_|__gxx_|_Z)/],
        ['Bionic libc', /^(__system_property_|__sF$|__errno$|__assert2$|arc4random|getprogname|strlcpy|strlcat)/]
      ];
      const categories = {};
      for (const name of importNames) {
        const hit = rules.find(rule => rule[1].test(name));
        const category = hit ? hit[0] : 'libc / outro';
        categories[category] = (categories[category] || 0) + 1;
      }
      const javaExports = exportNames.filter(name => name.startsWith('Java_'));
      return {
        path, valid: true, reason: 'ELF64 AArch64',
        abi: 'arm64-v8a', type: type === 3 ? 'ET_DYN' : 'ELF type ' + type,
        needed: neededNames, imports: importNames, exports: exportNames,
        categories, nativeActivity: exportNames.includes('android_main'),
        jniOnLoad: exportNames.includes('JNI_OnLoad'), javaExports
      };
    } catch (error) {
      return fail('Erro ao ler ELF: ' + error.message);
    }
  }

  return { analyzeElf };
});
