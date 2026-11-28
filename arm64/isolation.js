// VulkanGames ARM64 cross-origin isolation bootstrap.
// Registers the local COOP/COEP service worker on GitHub Pages so WebAssembly
// can use shared memory. This file is original project glue.
(function () {
  'use strict';

  const KEY = 'vulkangames.arm64.isolationReloads';
  const MAX_RELOADS = 2;
  const WINDOW_MS = 60000;
  const GIVE_UP_MS = 15000;
  const state = {
    status: window.crossOriginIsolated ? 'isolated' : 'pending',
    reason: ''
  };
  window.VulkanGamesIsolation = state;

  let storage = null;
  try {
    storage = window.sessionStorage;
    storage.getItem(KEY);
  } catch {
    storage = null;
  }

  function reloadCount() {
    if (!storage) return 0;
    try {
      const saved = JSON.parse(storage.getItem(KEY) || 'null');
      return saved && Date.now() - saved.at < WINDOW_MS ? Number(saved.count) || 0 : 0;
    } catch {
      return 0;
    }
  }

  function fail(reason) {
    if (state.status === 'unavailable') return;
    state.status = 'unavailable';
    state.reason = reason;
    window.dispatchEvent(new Event('vulkangames-isolation'));
  }

  window.coi = {
    coepCredentialless: () => false,
    shouldRegister: () => {
      if (window.crossOriginIsolated) {
        state.status = 'isolated';
        return false;
      }
      if (!window.isSecureContext) {
        fail('A página precisa estar em HTTPS.');
        return false;
      }
      if (!navigator.serviceWorker) {
        fail('Este navegador não oferece Service Workers.');
        return false;
      }
      if (!storage) {
        fail('O armazenamento de sessão está bloqueado.');
        return false;
      }
      if (navigator.serviceWorker.controller) {
        fail('O Service Worker controla a página, mas o isolamento não foi ativado.');
        return false;
      }
      if (reloadCount() >= MAX_RELOADS) {
        fail('O navegador não ativou o isolamento após duas tentativas.');
        return false;
      }
      return true;
    },
    doReload: () => {
      if (!storage) {
        fail('O armazenamento de sessão está bloqueado.');
        return;
      }
      try {
        storage.setItem(KEY, JSON.stringify({ count: reloadCount() + 1, at: Date.now() }));
      } catch {
        fail('Não foi possível guardar a tentativa de isolamento.');
        return;
      }
      window.location.reload();
    }
  };

  if (window.crossOriginIsolated) {
    try { storage?.removeItem(KEY); } catch {}
    state.status = 'isolated';
  } else if (window.crossOriginIsolated === false) {
    window.setTimeout(() => {
      if (!window.crossOriginIsolated && state.status === 'pending') {
        fail('O Service Worker de isolamento não foi instalado.');
      }
    }, GIVE_UP_MS);
  } else {
    fail('Este navegador não expõe cross-origin isolation.');
  }
})();
