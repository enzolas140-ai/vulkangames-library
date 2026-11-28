import "./movement.js";
import "./input.js";
import { createWorld } from "./world.js";
import { createLavaScythes } from "./scythes.js";
import { audio } from "./audio.js";

const API = "https://vulkanfps-rebuild-api.enzolas140.workers.dev";
const Movement = globalThis.VulkanMovement;
const Input = globalThis.VulkanInput;
if (!Movement || !Input) throw new Error("VulkanFPS controls failed to initialize");

const $ = id => document.getElementById(id);
const MAP_NAMES = { caldera: "CRATERA RUBRA", forge: "FORNALHA 09", obsidian: "CÂNION OBSIDIANA" };
const state = {
  token: null, profile: null, map: "caldera", roomCode: null, room: null,
  socket: null, selfId: null, players: [], inventory: [], loadout: [], catalog: [],
  storeFilter: "all", activePanel: "play", game: null, scythes: null,
  controller: null, inputState: null, movement: null, sequence: 0,
  animationFrame: 0, running: false, paused: false, lastToast: 0, hudToastTimer: 0,
};

async function request(path, method = "GET", body) {
  const headers = { Accept: "application/json" };
  if (state.token) headers.Authorization = "Bearer " + state.token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(API + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
  let data;
  try { data = await response.json(); } catch { data = { error: "INVALID_SERVER_RESPONSE" }; }
  if (!response.ok) {
    const error = new Error(data.message || data.error || "HTTP " + response.status);
    error.status = response.status;
    error.code = data.error;
    throw error;
  }
  return data;
}

function toast(message, duration = 2600) {
  const element = $("toast");
  element.textContent = message;
  element.classList.remove("hidden");
  clearTimeout(state.lastToast);
  state.lastToast = setTimeout(() => element.classList.add("hidden"), duration);
}

function hudToast(message, duration = 1500) {
  const element = $("hud-toast");
  element.textContent = message;
  element.classList.remove("hidden");
  clearTimeout(state.hudToastTimer);
  state.hudToastTimer = setTimeout(() => element.classList.add("hidden"), duration);
}

function showAuthMessage(message, error = false) {
  const element = $("auth-message");
  element.textContent = message;
  element.style.color = error ? "#f28b6c" : "";
}

async function authenticate(register) {
  const username = $("auth-username").value.trim();
  const password = $("auth-password").value;
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(username)) {
    showAuthMessage("Use um codinome de 3 a 16 letras, números, _ ou -.", true);
    return;
  }
  if (register && password.length < 12) {
    showAuthMessage("A senha precisa ter pelo menos 12 caracteres.", true);
    return;
  }
  if (!password || password.length > 128) {
    showAuthMessage("Informe uma senha válida.", true);
    return;
  }
  $("login-btn").disabled = $("register-btn").disabled = true;
  $("login-btn").textContent = register ? "CRIANDO CONTA..." : "AUTENTICANDO...";
  try {
    const result = await request(register ? "/api/register" : "/api/login", "POST", { username, password });
    state.token = result.session.token;
    state.profile = result.player;
    showDashboard();
    await refreshAccount();
    await Promise.all([refreshCatalog(), refreshLeaderboard()]);
    toast(register ? "Conta criada. 750 Cinder Credits adicionados." : "Acesso autorizado.");
  } catch (error) {
    const messages = {
      USERNAME_TAKEN: "Esse codinome já está em uso.",
      CREDENTIALS_INVALID: "Codinome ou senha incorretos.",
      AUTH_RATE_LIMIT: "Muitas tentativas. Aguarde antes de tentar novamente.",
      PASSWORD_INVALID: "A senha precisa ter entre 12 e 128 caracteres.",
      USERNAME_INVALID: "Codinome inválido.",
    };
    showAuthMessage(messages[error.code] || "Falha na autenticação: " + error.message, true);
  } finally {
    $("login-btn").disabled = $("register-btn").disabled = false;
    $("login-btn").innerHTML = "ENTRAR NA ARENA <span>↗</span>";
  }
}

function showDashboard() {
  $("auth-screen").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("profile-strip").classList.remove("hidden");
  updateProfileUI();
}

function updateProfileUI() {
  if (!state.profile) return;
  $("profile-name").textContent = state.profile.username.toUpperCase();
  $("profile-avatar").textContent = state.profile.username.slice(0, 1).toUpperCase();
  $("profile-level").textContent = String(state.profile.level).padStart(2, "0");
  $("profile-rank").textContent = state.profile.rank || "EMBER";
  $("profile-credits").textContent = Number(state.profile.credits || 0).toLocaleString("pt-BR");
  $("arsenal-credits").textContent = Number(state.profile.credits || 0).toLocaleString("pt-BR");
  $("rank-rating").textContent = Number(state.profile.rating || 1000).toLocaleString("pt-BR");
  $("rank-tier").textContent = (state.profile.rank || "EMBER") + " DIVISION";
}

async function refreshAccount() {
  const [me, inventory] = await Promise.all([request("/api/me"), request("/api/inventory")]);
  state.profile = me.player;
  state.inventory = inventory.items || [];
  state.loadout = inventory.loadout || [];
  updateProfileUI();
  renderInventory();
}

async function refreshCatalog() {
  const result = await request("/api/catalog");
  state.catalog = result.items || [];
  renderStore();
}

async function refreshLeaderboard() {
  const result = await request("/api/leaderboard?limit=50");
  renderLeaderboard(result.players || []);
}

function selectPanel(panel) {
  state.activePanel = panel;
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.panel === panel));
  document.querySelectorAll(".panel").forEach(element => element.classList.toggle("active", element.id === "panel-" + panel));
  if (panel === "arsenal") {
    refreshCatalog().catch(error => toast(error.message));
    refreshAccount().catch(error => toast(error.message));
  }
  if (panel === "ranking") refreshLeaderboard().catch(error => toast(error.message));
}

function itemAccent(item) {
  const value = item.metadata && item.metadata.accent;
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "#ec6238";
}

function itemDescription(item) {
  const descriptions = {
    scythe_skin: "Acabamento exclusivo para as Lava Scythes.",
    character_skin: "Visual de operador para as arenas de Vulkara.",
    weapon_skin: "Revestimento cosmético para uma arma.",
    banner: "Brasão de perfil visível no registro da arena.",
    finisher: "Animação de eliminação para futuras partidas.",
    emote: "Emote cosmético de operador.",
    gloves: "Luvas de combate para seu loadout.",
  };
  return descriptions[item.type] || "Cosmético original do universo Vulkan.";
}

function renderStore() {
  const grid = $("store-grid");
  const owned = new Set(state.inventory.map(item => item.item_id));
  const visible = state.catalog.filter(item => state.storeFilter === "all" || item.type === state.storeFilter);
  grid.replaceChildren();
  if (!visible.length) {
    grid.innerHTML = '<div class="loading-state">NENHUM ITEM NESTA CATEGORIA.</div>';
    return;
  }
  for (const item of visible) {
    const itemOwned = owned.has(item.itemId);
    const accent = itemAccent(item);
    const typeClass = item.type === "character_skin" ? "character" : item.type === "weapon_skin" ? "weapon" : "";
    const card = document.createElement("article");
    card.className = "store-item";
    card.innerHTML =
      '<div class="item-preview ' + typeClass + '" style="--item-glow:' + accent + '">' +
        '<span class="rarity">' + escapeHTML(item.rarity) + '</span>' +
        '<span class="item-type">' + escapeHTML(item.type.replaceAll("_", " ").toUpperCase()) + '</span>' +
      '</div><div class="item-copy"><h3>' + escapeHTML(item.name) + '</h3><p>' +
        escapeHTML(itemDescription(item)) + '</p><div class="item-bottom">' +
        '<span class="item-price">' + (item.price === 0 ? "GRÁTIS" : "✦ " + Number(item.price).toLocaleString("pt-BR")) +
        ' <small>' + (item.price === 0 ? "" : "CINDER") + '</small></span>' +
        '<button class="secondary-button item-action ' + (itemOwned ? "owned" : "") +
        '" data-item-action="' + escapeHTML(item.itemId) + '">' + (itemOwned ? "EQUIPAR" : "ADQUIRIR") + '</button>' +
      '</div></div>';
    card.querySelector("[data-item-action]").addEventListener("click", () => {
      if (itemOwned) equipItem(item);
      else purchaseItem(item);
    });
    grid.append(card);
  }
}

function renderInventory() {
  const grid = $("inventory-grid");
  const owned = state.inventory || [];
  grid.replaceChildren();
  if (!owned.length) {
    grid.textContent = "Seu inventário ainda está vazio.";
    return;
  }
  const equipped = new Map(state.loadout.map(entry => [entry.loadout_slot, entry.item_id]));
  for (const item of owned) {
    const slot = slotForType(item.item_type);
    const isEquipped = slot && equipped.get(slot) === item.item_id;
    const chip = document.createElement("div");
    chip.className = "inventory-chip";
    chip.textContent = item.display_name + (isEquipped ? " · EQUIPADO" : "");
    if (slot && !isEquipped) {
      const button = document.createElement("button");
      button.textContent = "EQUIPAR";
      button.addEventListener("click", () => equipItem({
        itemId: item.item_id, name: item.display_name, type: item.item_type,
      }));
      chip.append(button);
    }
    grid.append(chip);
  }
}

function slotForType(type) {
  return ({
    scythe_skin: "melee", character_skin: "character", weapon_skin: "primary",
    gloves: "gloves", banner: "banner", finisher: "finisher", emote: "emote",
  })[type] || null;
}

async function purchaseItem(item) {
  try {
    const result = await request("/api/purchase", "POST", { itemId: item.itemId, requestId: crypto.randomUUID() });
    toast("Adquirido: " + item.name);
    state.profile.credits = result.credits;
    await refreshAccount();
    renderStore();
  } catch (error) {
    const messages = { NOT_ENOUGH_CREDITS: "Cinder Credits insuficientes.", ITEM_ALREADY_OWNED: "Você já possui este item." };
    toast(messages[error.code] || "Compra não concluída: " + error.message);
  }
}

async function equipItem(item) {
  const slot = slotForType(item.type || item.item_type);
  if (!slot) {
    toast("Este cosmético não possui um slot equipável nesta versão.");
    return;
  }
  try {
    await request("/api/loadout", "PUT", { slot, itemId: item.itemId || item.item_id });
    await refreshAccount();
    renderStore();
    toast(item.name + " equipado.");
  } catch (error) {
    toast("Não foi possível equipar: " + error.message);
  }
}

function renderLeaderboard(players) {
  const rows = $("leaderboard-rows");
  rows.replaceChildren();
  if (!players.length) {
    rows.innerHTML = '<div class="loading-state">AINDA NÃO HÁ OPERADORES REGISTRADOS.</div>';
    return;
  }
  for (const player of players) {
    const row = document.createElement("div");
    row.className = "leader-row";
    row.innerHTML =
      '<span class="position">' + String(player.position).padStart(2, "0") + '</span>' +
      '<strong>' + escapeHTML(player.username) + '</strong>' +
      '<small>' + escapeHTML(player.rank_tier) + '</small>' +
      '<small>' + Number(player.wins || 0) + '</small>' +
      '<strong>' + Number(player.rating || 0).toLocaleString("pt-BR") + '</strong>';
    rows.append(row);
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function setMap(map) {
  if (!MAP_NAMES[map]) return;
  state.map = map;
  document.querySelectorAll(".map-card").forEach(card => card.classList.toggle("selected", card.dataset.map === map));
}

async function createRoom() {
  audio.startMusic();
  try {
    const result = await request("/api/rooms", "POST", { map: state.map, mode: "casual" });
    state.roomCode = result.roomCode;
    $("room-code-result").textContent = result.roomCode;
    $("room-result").classList.remove("hidden");
    await connectRoom(result.roomCode);
  } catch (error) {
    toast("Não foi possível criar a sala: " + error.message);
  }
}

async function joinRoom(code) {
  audio.startMusic();
  const normalized = String(code || "").trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(normalized)) {
    toast("O código precisa ter seis caracteres.");
    return;
  }
  await connectRoom(normalized);
}

async function connectRoom(code) {
  audio.startMusic();
  if (!state.token) {
    toast("Entre na sua conta antes de jogar.");
    return;
  }
  $("create-room-btn").disabled = $("join-room-btn").disabled = true;
  toast("Solicitando conexão segura à sala...");
  try {
    const result = await request("/api/ws-ticket", "POST", {});
    state.roomCode = code;
    const url = "wss://vulkanfps-rebuild-api.enzolas140.workers.dev/ws/room/" +
      encodeURIComponent(code) + "?map=" + encodeURIComponent(state.map) +
      "&mode=casual&ticket=" + encodeURIComponent(result.ticket);
    const socket = new WebSocket(url);
    state.socket = socket;
    socket.addEventListener("open", () => {
      $("room-code-result").textContent = code;
      $("room-result").classList.remove("hidden");
      startGame();
      $("hud-connection").textContent = "SALA CONECTADA · " + code;
      hudToast("CONEXÃO ESTABELECIDA");
    }, { once: true });
    socket.addEventListener("message", event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      handleServerMessage(message);
    });
    socket.addEventListener("close", event => {
      if (state.running) {
        hudToast("CONEXÃO ENCERRADA · " + event.code, 3500);
        setTimeout(exitGame, 1200);
      }
    });
    socket.addEventListener("error", () => {
      toast("Falha na conexão WebSocket. Tente criar outra sala.", 4200);
      if (state.running) exitGame();
    });
  } catch (error) {
    toast("Falha ao preparar a conexão: " + error.message);
  } finally {
    $("create-room-btn").disabled = $("join-room-btn").disabled = false;
  }
}

function startGame() {
  if (state.running) return;
  state.running = true;
  state.paused = false;
  $("shell").classList.add("hidden");
  $("game-screen").classList.remove("hidden");
  $("hud-map").textContent = MAP_NAMES[state.map];
  $("hud-room").textContent = state.roomCode || "------";
  state.game = createWorld($("arena-canvas"), state.map);
  state.movement = Movement.createMovementState({ x: state.game.spawn.x, y: 0, z: state.game.spawn.z, yaw: 0 });
  state.scythes = createLavaScythes(state.game.camera);
  state.inputState = Input.createInputState({ sensitivity: 0.0018, deadZone: 0.13 });
  state.controller = Input.bindInputControls(state.inputState, {
    canvas: $("arena-canvas"),
    joystick: $("joystick"),
    lookZone: $("look-zone"),
    actions: {
      fire: $("touch-fire"), jump: $("touch-jump"), slide: $("touch-slide"),
      dash: $("touch-dash"), aim: $("touch-aim"),
    },
    pulses: { reload: $("touch-reload") },
  });
  state.controller.setActive(true);
  $("arena-canvas").focus();
  $("pause-overlay").classList.add("hidden");
  $("hud-hp").textContent = "100";
  $("hud-shield").textContent = "50";
  $("hp-meter").style.width = "100%";
  $("shield-meter").style.width = "100%";
  $("energy-meter").style.width = "100%";
  state.sequence = 0;
  state.lastFire = false;
  let last = performance.now();
  let accumulator = 0;
  let netAccumulator = 0;
  let scytheSoundCooldown = 0;
  let localCombo = 0;
  const fixedStep = 1 / 120;

  function frame(now) {
    if (!state.running) return;
    const frameDelta = Math.min(0.08, Math.max(0, (now - last) / 1000));
    last = now;
    if (!state.paused) {
      accumulator += frameDelta;
      while (accumulator >= fixedStep) {
        const controls = state.controller.sample();
        state.movement.yaw -= controls.lookX * 0.00175;
        state.movement.pitch = Math.max(-1.35, Math.min(1.35, state.movement.pitch - controls.lookY * 0.00175));
        const result = Movement.stepMovement(state.movement, controls, fixedStep, state.game);
        scytheSoundCooldown = Math.max(0, scytheSoundCooldown - fixedStep);
        if (controls.fireHeld && scytheSoundCooldown <= 0) {
          audio.playScythe((localCombo++ % 3) + 1);
          scytheSoundCooldown = 0.42;
        }
        for (const event of result.events) {
          if (event === "dash") { hudToast("DASH"); audio.playDash(); }
          if (event === "slide-start") hudToast("SLIDE");
        }
        state.scythes.update(fixedStep, {
          forward: controls.forward, strafe: controls.strafe,
          fireHeld: controls.fireHeld, sliding: state.movement.sliding,
          dash: result.events.includes("dash"),
        });
        netAccumulator += fixedStep;
        if (state.socket && state.socket.readyState === WebSocket.OPEN && netAccumulator >= 1 / 30) {
          netAccumulator = 0;
          state.sequence++;
          state.socket.send(JSON.stringify({
            type: "input", seq: state.sequence,
            forward: controls.forward, strafe: controls.strafe,
            yaw: state.movement.yaw, pitch: state.movement.pitch,
            jumpHeld: controls.jumpHeld, crouchHeld: controls.crouchHeld,
            dashHeld: controls.dashHeld, sprintHeld: controls.sprintHeld,
            fireHeld: controls.fireHeld, reloadPressed: controls.reloadPressed, weapon: 0,
          }));
        }
        $("energy-meter").style.width = state.movement.energy + "%";
        $("energy-label").textContent = Math.floor(state.movement.energy) + "%";
        accumulator -= fixedStep;
      }
      state.game.setCamera(state.movement);
      state.game.updateRemote(state.players, state.selfId, frameDelta);
      state.game.render(now / 1000, frameDelta);
    }
    state.animationFrame = requestAnimationFrame(frame);
  }
  state.animationFrame = requestAnimationFrame(frame);
}

function handleServerMessage(message) {
  if (message.type === "welcome") {
    state.selfId = message.playerId;
    state.room = message.room;
    state.players = message.players || [];
    const self = state.players.find(player => player.id === state.selfId);
    if (self && state.movement) {
      state.movement.x = self.x;
      state.movement.z = self.z;
      state.movement.yaw = self.yaw;
    }
    if (state.game) state.game.updateRemote(state.players, state.selfId, 0.1);
    return;
  }
  if (message.type === "snapshot") {
    state.players = message.players || [];
    const self = state.players.find(player => player.id === state.selfId);
    if (self) {
      if (state.movement) {
        const distance = Math.hypot(self.x - state.movement.x, self.z - state.movement.z);
        if (distance > 2.2) {
          state.movement.x = self.x; state.movement.z = self.z; state.movement.y = self.y;
        } else {
          state.movement.x += (self.x - state.movement.x) * 0.18;
          state.movement.z += (self.z - state.movement.z) * 0.18;
        }
      }
      $("hud-kills").textContent = self.kills;
      $("hud-deaths").textContent = self.deaths;
      $("hud-hp").textContent = Math.ceil(self.hp);
      $("hud-shield").textContent = Math.ceil(self.shield);
      $("hp-meter").style.width = self.hp + "%";
      $("shield-meter").style.width = (self.shield / 50 * 100) + "%";
    }
    if (state.game) state.game.updateRemote(state.players, state.selfId, 1 / 15);
    for (const event of message.events || []) {
      if (event.type === "elimination") {
        if (event.attacker === state.selfId) hudToast("ELIMINAÇÃO · +1");
        if (event.victim === state.selfId) hudToast("VOCÊ FOI ELIMINADO", 2500);
      }
      if (event.type === "damage" && event.victim === state.selfId) {
        audio.playDamage();
        $("game-screen").classList.add("damaged");
      } else if (event.type === "damage" && event.attacker === state.selfId) {
        audio.playHit();
      }
      if (event.type === "damage" && event.victim === state.selfId) {
        $("game-screen").classList.add("damaged");
        setTimeout(() => $("game-screen").classList.remove("damaged"), 120);
      }
    }
    return;
  }
  if (message.type === "match-finished") {
    hudToast("PARTIDA ENCERRADA · ATUALIZANDO PERFIL", 4500);
    refreshAccount().catch(() => {});
    return;
  }
  if (message.type === "match-abandoned") hudToast("SALA ENCERRADA · AGUARDANDO MAIS PILOTOS", 3500);
  if (message.type === "error") hudToast("INPUT REJEITADO PELO SERVIDOR");
}

function pauseGame() {
  if (!state.running) return;
  state.paused = true;
  state.controller?.setActive(false);
  $("pause-overlay").classList.remove("hidden");
}

function resumeGame() {
  if (!state.running) return;
  state.paused = false;
  $("pause-overlay").classList.add("hidden");
  state.controller?.setActive(true);
  $("arena-canvas").focus();
}

function exitGame() {
  if (!state.running) return;
  state.running = false;
  state.paused = false;
  cancelAnimationFrame(state.animationFrame);
  state.controller?.destroy();
  state.controller = null;
  state.scythes?.dispose();
  state.scythes = null;
  state.game?.dispose();
  state.game = null;
  state.inputState = null;
  state.movement = null;
  state.players = [];
  state.selfId = null;
  audio.stopMusic();
  if (state.socket) {
    const socket = state.socket;
    state.socket = null;
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close(1000, "leave match");
  }
  $("game-screen").classList.add("hidden");
  $("shell").classList.remove("hidden");
  refreshAccount().catch(() => {});
}

async function logout() {
  try { await request("/api/logout", "POST", {}); } catch {}
  state.token = null;
  state.profile = null;
  state.inventory = [];
  state.loadout = [];
  $("dashboard").classList.add("hidden");
  $("profile-strip").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  $("auth-password").value = "";
  showAuthMessage("Sessão encerrada. Entre novamente para continuar.");
  toast("Sessão encerrada.");
}

function bindUI() {
  $("login-btn").addEventListener("click", () => authenticate(false));
  $("register-btn").addEventListener("click", () => authenticate(true));
  $("auth-password").addEventListener("keydown", event => {
    if (event.key === "Enter") authenticate(false);
  });
  $("auth-username").addEventListener("keydown", event => {
    if (event.key === "Enter") $("auth-password").focus();
  });
  $("logout-btn").addEventListener("click", logout);
  document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => selectPanel(button.dataset.panel)));
  document.querySelectorAll(".map-card").forEach(card => card.addEventListener("click", () => setMap(card.dataset.map)));
  document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => {
    state.storeFilter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item === button));
    renderStore();
  }));
  $("create-room-btn").addEventListener("click", createRoom);
  $("join-room-btn").addEventListener("click", () => joinRoom($("room-code").value));
  $("room-code").addEventListener("keydown", event => { if (event.key === "Enter") joinRoom($("room-code").value); });
  $("copy-room-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode || "");
      toast("Código copiado.");
    } catch {
      $("room-code").value = state.roomCode || "";
      toast("Código colocado no campo de entrada.");
    }
  });
  $("exit-match-btn").addEventListener("click", exitGame);
  $("pause-exit-btn").addEventListener("click", exitGame);
  $("resume-btn").addEventListener("click", resumeGame);
  document.addEventListener("keydown", event => {
    if (event.code === "Escape" && state.running) {
      event.preventDefault();
      if (state.paused) resumeGame(); else pauseGame();
    }
    if (event.code === "Tab" && state.running) event.preventDefault();
  });
  $("touch-reload").addEventListener("click", () => hudToast("FOICES · SEM RECARGA"));
}

function initialize() {
  bindUI();
  $("server-status").title = "Worker multiplayer e banco D1 online";
}

initialize();
