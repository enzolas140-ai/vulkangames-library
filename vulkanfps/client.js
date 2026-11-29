import "./movement.js";
import "./input.js";
import { createWorld, createOperatorPreview } from "./world.js";
import { createLavaScythes } from "./scythes.js";
import { createFirearmRig } from "./firearms.js";
import { createPracticeBots } from "./bots.js";
import { audio } from "./audio.js";

const PROFILE_KEY = "vulkanfps-guest-profile-v1";
const OPERATORS = [
  { id: "pyrebound", name: "PYREBOUND", faction: "OS FORJADOS", unlock: "INICIAL", team: "red", level: 1 },
  { id: "ashen-guard", name: "ASHEN GUARD", faction: "GUARDIÕES DA FORJA", unlock: "NÍVEL 5", team: "gold", level: 5 },
  { id: "obsidian-choir", name: "OBSIDIAN CHOIR", faction: "OS EXILADOS", unlock: "NÍVEL 10", team: "blue", level: 10 },
];
function makeGuestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes.map((value, index) => ([4, 6, 8, 10].includes(index) ? "-" : "") + value.toString(16).padStart(2, "0")).join("");
}
function loadGuestProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (saved && typeof saved.nickname === "string") return {
      id: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.id || "") ? saved.id : makeGuestId(),
      nickname: saved.nickname.slice(0, 16),
      character: saved.character || "pyrebound", level: Math.max(1, Number(saved.level) || 1),
      xp: Math.max(0, Number(saved.xp) || 0), credits: Math.max(0, Number(saved.credits) || 750),
      kills: Math.max(0, Number(saved.kills) || 0), deaths: Math.max(0, Number(saved.deaths) || 0),
      wins: Math.max(0, Number(saved.wins) || 0), unlocked: Array.isArray(saved.unlocked) ? saved.unlocked : ["pyrebound"],
      unlockedItems: Array.isArray(saved.unlockedItems) ? saved.unlockedItems : ["scythe-ember"],
    };
  } catch {}
  return { id: makeGuestId(), nickname: "PYREBOUND", character: "pyrebound", level: 1, xp: 0, credits: 750, kills: 0, deaths: 0, wins: 0, unlocked: ["pyrebound"], unlockedItems: ["scythe-ember"] };
}
function saveGuestProfile() {
  if (!state.profile) return;
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify({
    id: state.profile.id, nickname: state.profile.username, character: state.profile.character,
    level: state.profile.level, xp: state.profile.xp, credits: state.profile.credits,
    kills: state.profile.kills, deaths: state.profile.deaths, wins: state.profile.wins,
    unlocked: state.profile.unlocked || ["pyrebound"],
    unlockedItems: state.profile.unlockedItems || ["scythe-ember"],
  })); } catch (error) { console.warn("[VulkanFPS] local profile could not be saved", error); }
}
const Movement = globalThis.VulkanMovement;
const Input = globalThis.VulkanInput;
if (!Movement || !Input) throw new Error("VulkanFPS controls failed to initialize");

const $ = id => document.getElementById(id);
const MAP_NAMES = { caldera: "CRATERA RUBRA", forge: "FORNALHA 09", obsidian: "CÂNION OBSIDIANA" };
const state = {
  token: null, profile: null, map: "caldera", roomCode: null, room: null,
  socket: null, selfId: null, players: [], inventory: [], loadout: [], catalog: [],
  storeFilter: "all", activePanel: "play", game: null, scythes: null, firearms: null, currentWeapon: 0,
  controller: null, inputState: null, movement: null, sequence: 0, menuPreview: null,
  animationFrame: 0, running: false, paused: false, lastToast: 0, hudToastTimer: 0,
  practiceBots: null, practiceKills: 0, practiceDeaths: 0,
  localVitals: { hp: 100, shield: 50, respawning: false },
};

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

function updateWeaponQuickbar() {
  document.querySelectorAll(".weapon-slot").forEach(slot => {
    const selected = Number(slot.dataset.weaponSlot) === state.currentWeapon;
    slot.classList.toggle("active", selected);
    slot.setAttribute("aria-current", selected ? "true" : "false");
  });
}

function showAuthMessage(message, error = false) {
  const element = $("auth-message");
  element.textContent = message;
  element.style.color = error ? "#f28b6c" : "";
}

function beginGuestSession() {
  const nickname = $("auth-username").value.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 16);
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(nickname)) {
    showAuthMessage("Escolha um nickname de 3 a 16 caracteres.", true);
    return;
  }
  const saved = loadGuestProfile();
  state.profile = {
    ...saved, username: nickname,
    character: $("operator-select").value || saved.character || "pyrebound",
    rank: "EMBER", rating: 1000, level: saved.level || 1,
  };
  if (!(state.profile.unlocked || []).includes(state.profile.character)) state.profile.character = "pyrebound";
  renderOperatorOptions();
  saveGuestProfile();
  showDashboard();
  renderLocalCatalog();
  renderInventory();
  renderLeaderboard([{ username: state.profile.username, rank_tier: "EMBER", wins: state.profile.wins, rating: 1000, position: 1 }]);
  toast("OPERADOR REGISTRADO LOCALMENTE · SEM CONTA");
  state.menuPreview?.setCharacter(state.profile.character);
}

function renderLocalCatalog() {
  const unlocked = new Set(state.profile?.unlocked || ["pyrebound"]);
  state.catalog = [
    { itemId: "pyrebound-default", name: "PYREBOUND · FORJADO", type: "character_skin", rarity: "COMUM", price: 0, metadata: { accent: "#ef6037" }, isDefault: true },
    { itemId: "ashen-guard", name: "ASHEN GUARD", type: "character_skin", rarity: "RARO", price: 500, metadata: { accent: "#d8ad72" } },
    { itemId: "obsidian-choir", name: "OBSIDIAN CHOIR", type: "character_skin", rarity: "ÉPICO", price: 900, metadata: { accent: "#55cde9" } },
    { itemId: "scythe-ember", name: "FOICES · EMBER CORE", type: "scythe_skin", rarity: "COMUM", price: 0, metadata: { accent: "#ff6a35" }, isDefault: true },
    { itemId: "scythe-blue", name: "FOICES · AZURE FISSURE", type: "scythe_skin", rarity: "ÉPICO", price: 650, metadata: { accent: "#55cde9" } },
  ];
  const ownedItems = new Set(state.profile?.unlockedItems || ["scythe-ember"]);
  state.inventory = [
    { item_id: "pyrebound-default", display_name: "PYREBOUND · FORJADO", item_type: "character_skin" },
    ...[...ownedItems].map(id => ({ item_id: id, display_name: id === "scythe-blue" ? "FOICES · AZURE FISSURE" : "FOICES · EMBER CORE", item_type: "scythe_skin" })),
    ...[...unlocked].filter(id => id !== "pyrebound").map(id => ({ item_id: id, display_name: id === "ashen-guard" ? "ASHEN GUARD" : "OBSIDIAN CHOIR", item_type: "character_skin" })),
  ];
  state.loadout = [];
  renderStore();
  updateProfileUI();
}

function renderOperatorOptions() {
  const select = $("operator-select");
  if (!select) return;
  const unlocked = new Set(state.profile?.unlocked || ["pyrebound"]);
  for (const option of select.options) {
    const id = option.value;
    const open = unlocked.has(id);
    option.disabled = !open;
    option.textContent = id === "pyrebound" ? "PYREBOUND · INICIAL" :
      id === "ashen-guard" ? (open ? "ASHEN GUARD · DESBLOQUEADO" : "ASHEN GUARD · BLOQUEADO") :
      (open ? "OBSIDIAN CHOIR · DESBLOQUEADO" : "OBSIDIAN CHOIR · BLOQUEADO");
  }
  select.value = unlocked.has(state.profile?.character) ? state.profile.character : "pyrebound";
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
  if (!state.profile) return;
  updateProfileUI();
  renderLocalCatalog();
  renderInventory();
}
async function refreshCatalog() { renderLocalCatalog(); }
async function refreshLeaderboard() {
  renderLeaderboard([{
    username: state.profile?.username || "OPERADOR",
    rank_tier: "EMBER", wins: state.profile?.wins || 0,
    rating: 1000, position: 1,
  }]);
}

function selectPanel(panel) {
  state.activePanel = panel;
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.panel === panel));
  document.querySelectorAll(".panel").forEach(element => element.classList.toggle("active", element.id === "panel-" + panel));
  if (panel === "arsenal") { renderLocalCatalog(); renderInventory(); }
  if (panel === "ranking") refreshLeaderboard();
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
  const owned = new Set((state.profile.unlocked || []).map(id => id));
  if (item.type === "character_skin" && owned.has(item.itemId)) { toast("OPERADOR JÁ DESBLOQUEADO"); return; }
  if (Number(state.profile.credits || 0) < Number(item.price || 0)) { toast("CINDER INSUFICIENTE · JOGUE PARTIDAS PARA GANHAR CRÉDITOS"); return; }
  state.profile.credits -= Number(item.price || 0);
  if (item.type === "character_skin") {
    state.profile.unlocked = [...owned, item.itemId];
    state.profile.character = item.itemId;
  } else {
    state.profile.unlockedItems ||= ["scythe-ember"];
    if (!state.profile.unlockedItems.includes(item.itemId)) state.profile.unlockedItems.push(item.itemId);
  }
  saveGuestProfile();
  renderLocalCatalog();
  renderInventory();
  state.menuPreview?.setCharacter(state.profile.character);
  toast("DESBLOQUEADO · " + item.name);
}

async function equipItem(item) {
  const id = item.itemId || item.item_id;
  if (id === "ashen-guard" || id === "obsidian-choir" || id === "pyrebound-default") {
    const character = id === "pyrebound-default" ? "pyrebound" : id;
    if (!(state.profile.unlocked || []).includes(character)) { toast("PERSONAGEM BLOQUEADO"); return; }
    state.profile.character = character;
    saveGuestProfile();
    state.menuPreview?.setCharacter(character);
  }
  toast((item.name || item.display_name) + " EQUIPADO");
  renderLocalCatalog();
  renderInventory();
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

function newRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, value => chars[value % chars.length]).join("");
}
async function createRoom() {
  audio.startMusic();
  state.roomCode = newRoomCode();
  $("room-code-result").textContent = state.roomCode;
  $("room-result").classList.remove("hidden");
  await connectRoom(state.roomCode);
}
async function joinRoom(code) {
  audio.startMusic();
  const normalized = String(code || "").trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(normalized)) { toast("O código precisa ter seis caracteres."); return; }
  await connectRoom(normalized);
}
async function connectRoom(code) {
  if (!state.profile) { toast("Escolha seu operador antes de entrar."); return; }
  $("create-room-btn").disabled = $("join-room-btn").disabled = true;
  toast("CONECTANDO COMO CONVIDADO · SEM LOGIN");
  const url = "wss://vulkanfps-rebuild-api.enzolas140.workers.dev/ws/room/" +
    encodeURIComponent(code) + "?map=" + encodeURIComponent(state.map) +
    "&guest=1&id=" + encodeURIComponent(state.profile.id) +
    "&name=" + encodeURIComponent(state.profile.username);
  try {
    const socket = new WebSocket(url);
    state.socket = socket;
    socket.addEventListener("open", () => {
      $("room-code-result").textContent = code;
      $("room-result").classList.remove("hidden");
      startGame();
      $("hud-connection").textContent = "CONVIDADO · SALA " + code;
      hudToast("CONEXÃO ESTABELECIDA");
    }, { once: true });
    socket.addEventListener("message", event => {
      let message; try { message = JSON.parse(event.data); } catch { return; }
      handleServerMessage(message);
    });
    socket.addEventListener("close", event => {
      if (state.running) {
        hudToast("CONEXÃO ENCERRADA · " + event.code, 3500);
        setTimeout(exitGame, 1200);
      }
    });
    socket.addEventListener("error", () => {
      toast("SERVIDOR INDISPONÍVEL · ENTRE EM MODO TREINO");
      if (!state.running) startPractice();
    });
  } catch (error) {
    toast("SERVIDOR INDISPONÍVEL · " + error.message);
    startPractice();
  } finally {
    $("create-room-btn").disabled = $("join-room-btn").disabled = false;
  }
}
function startPractice() {
  if (!state.profile) return;
  state.roomCode = "TREINO";
  state.players = [];
  state.selfId = null;
  state.socket = null;
  startGame();
  $("hud-connection").textContent = "TREINO LOCAL · SEM LOGIN";
  hudToast("MODO TREINO INICIADO");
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
  state.localVitals = { hp: 100, shield: 50, respawning: false };
  state.practiceKills = 0;
  state.practiceDeaths = 0;
  state.practiceBots = state.roomCode === "TREINO" ? createPracticeBots(state.game, state.movement, {
    onDamage: amount => {
      if (state.localVitals.respawning) return;
      const shieldLoss = Math.min(state.localVitals.shield, amount * 0.7);
      state.localVitals.shield = Math.max(0, state.localVitals.shield - shieldLoss);
      state.localVitals.hp = Math.max(0, state.localVitals.hp - (amount - shieldLoss));
      $("hud-hp").textContent = Math.ceil(state.localVitals.hp);
      $("hud-shield").textContent = Math.ceil(state.localVitals.shield);
      $("hp-meter").style.width = state.localVitals.hp + "%";
      $("shield-meter").style.width = (state.localVitals.shield / 50 * 100) + "%";
      $("game-screen").classList.add("damaged");
      setTimeout(() => $("game-screen").classList.remove("damaged"), 120);
      audio.playDamage();
      if (state.localVitals.hp <= 0) {
        state.localVitals.respawning = true;
        state.practiceDeaths++;
        $("hud-deaths").textContent = state.practiceDeaths;
        hudToast("OPERADOR DERRUBADO · RENASCENDO", 1800);
        setTimeout(() => {
          if (!state.running || !state.game || !state.movement) return;
          state.movement.x = state.game.spawn.x;
          state.movement.y = 0;
          state.movement.z = state.game.spawn.z;
          state.movement.vx = 0;
          state.movement.vz = 0;
          state.localVitals = { hp: 100, shield: 50, respawning: false };
          $("hud-hp").textContent = "100";
          $("hud-shield").textContent = "50";
          $("hp-meter").style.width = "100%";
          $("shield-meter").style.width = "100%";
          hudToast("VOCÊ VOLTOU À ARENA");
        }, 1350);
      }
    },
    onEliminate: () => {
      state.practiceKills++;
      $("hud-kills").textContent = state.practiceKills;
      if (state.profile) {
        state.profile.kills = (state.profile.kills || 0) + 1;
        state.profile.xp = (state.profile.xp || 0) + 30;
        state.profile.credits = (state.profile.credits || 0) + 20;
        state.profile.level = Math.min(100, 1 + Math.floor(state.profile.xp / 500));
        saveGuestProfile();
        updateProfileUI();
      }
      hudToast("INIMIGO ELIMINADO · +30 XP · +20 CINDER", 1900);
    },
    onPickup: value => {
      if (state.profile) {
        state.profile.credits = (state.profile.credits || 0) + value;
        state.profile.xp = (state.profile.xp || 0) + 5;
        saveGuestProfile();
        updateProfileUI();
      }
      hudToast("CINDER COLETADO · +" + value, 1400);
    },
  }) : null;
  state.scythes = createLavaScythes(state.game.camera, {
    onAttack: () => state.practiceBots?.melee(),
  });
  state.firearms = createFirearmRig(state.game.camera, {
    onFire: weapon => {
      audio.playGun(weapon);
      state.practiceBots?.shoot(weapon);
    },
    onReload: () => audio.playReload(),
  });
  state.currentWeapon = 0;
  updateWeaponQuickbar();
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
  let intro = $("intro-cinematic");
  const introStart = performance.now();
  const introDuration = 2700;
  const introLines = {
    caldera: "A FORJA PRIMORDIAL ESTÁ DESPERTANDO.",
    forge: "O NÚCLEO DA FORNALHA 09 ESTÁ INSTÁVEL.",
    obsidian: "O CÂNION ESTÁ CANTANDO SOB O VIDRO.",
  };
  if (intro) {
    $("cinematic-title").textContent = MAP_NAMES[state.map];
    $("cinematic-subtitle").textContent = introLines[state.map] || introLines.caldera;
    $("cinematic-operator").textContent = state.profile?.username?.toUpperCase() || "PYREBOUND";
    intro.classList.remove("closing");
    intro.classList.add("visible");
    intro.setAttribute("aria-hidden", "false");
  }
  state.controller.setActive(false);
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
        if (controls.weaponSlot != null) state.currentWeapon = controls.weaponSlot;
        if (controls.weaponDelta) state.currentWeapon = (state.currentWeapon + controls.weaponDelta + 5) % 5;
        state.currentWeapon = Math.max(0, Math.min(4, state.currentWeapon));
        state.firearms.setWeapon(state.currentWeapon);
        updateWeaponQuickbar();
        state.firearms.setFiring(controls.fireHeld && state.currentWeapon !== 0);
        if (controls.reloadPressed) state.firearms.reload();
        state.firearms.update(fixedStep);
        state.scythes.rig.visible = state.currentWeapon === 0;
        scytheSoundCooldown = Math.max(0, scytheSoundCooldown - fixedStep);
        if (controls.fireHeld && state.currentWeapon === 0 && scytheSoundCooldown <= 0) {
          audio.playScythe((localCombo++ % 3) + 1);
          scytheSoundCooldown = 0.42;
        }
        const weaponNames = ["LAVA SCYTHE", "EMBER RIFLE", "CINDER SHOTGUN", "OBSIDIAN RAIL", "FORGE PISTOL"];
        $("hud-weapon-name").textContent = weaponNames[state.currentWeapon];
        const localAmmo = state.firearms.getAmmo();
        $("hud-ammo").textContent = state.currentWeapon === 0 ? "∞" :
          localAmmo.loading ? "RECARREGANDO" : localAmmo.mag + " / " + localAmmo.reserve;
        for (const event of result.events) {
          if (event === "dash") { hudToast("DASH"); audio.playDash(); }
          if (event === "slide-start") hudToast("SLIDE");
        }
        state.scythes.update(fixedStep, {
          forward: controls.forward, strafe: controls.strafe,
          fireHeld: controls.fireHeld && state.currentWeapon === 0, sliding: state.movement.sliding,
          dash: result.events.includes("dash"),
        });
        state.practiceBots?.update(fixedStep, now / 1000);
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
            fireHeld: controls.fireHeld, reloadPressed: controls.reloadPressed, weapon: state.currentWeapon,
          }));
        }
        $("energy-meter").style.width = state.movement.energy + "%";
        $("energy-label").textContent = Math.floor(state.movement.energy) + "%";
        accumulator -= fixedStep;
      }
      state.game.setCamera(state.movement);
      if (intro) {
        const progress = Math.max(0, Math.min(1, (now - introStart) / introDuration));
        const cinematic = 1 - progress;
        state.game.camera.position.y += Math.sin(cinematic * Math.PI * 0.5) * 2.4;
        state.game.camera.position.x += Math.sin(cinematic * 0.6) * 1.4;
        state.game.camera.rotation.y = state.movement.yaw + cinematic * 0.72;
        state.game.camera.rotation.x = (state.movement.pitch || 0) - cinematic * 0.18;
        if (progress >= 1) {
          intro.classList.add("closing");
          intro.setAttribute("aria-hidden", "true");
          state.controller?.setActive(!state.paused);
          intro.remove();
          intro = null;
        }
      }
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
      if (Array.isArray(self.ammo) && Array.isArray(self.reserve) && self.weapon === state.currentWeapon) {
        $("hud-ammo").textContent = state.currentWeapon === 0 ? "∞" : self.ammo[self.weapon] + " / " + self.reserve[self.weapon];
      }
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
        setTimeout(() => $("game-screen").classList.remove("damaged"), 120);
      } else if (event.type === "damage" && event.attacker === state.selfId) {
        audio.playHit();
      }
    }
    return;
  }
  if (message.type === "match-finished") {
    const standings = Array.isArray(message.standings) ? message.standings : [];
    const self = standings.find(player => player.id === state.selfId);
    if (self && state.profile) {
      const won = standings[0]?.id === state.selfId;
      const xpEarned = 60 + self.kills * 18 + (won ? 100 : 0);
      const creditsEarned = 45 + self.kills * 7 + (won ? 75 : 0);
      state.profile.xp = (state.profile.xp || 0) + xpEarned;
      state.profile.credits = (state.profile.credits || 0) + creditsEarned;
      state.profile.kills = (state.profile.kills || 0) + (self.kills || 0);
      state.profile.deaths = (state.profile.deaths || 0) + (self.deaths || 0);
      if (won) state.profile.wins = (state.profile.wins || 0) + 1;
      state.profile.level = Math.min(100, 1 + Math.floor(state.profile.xp / 500));
      state.profile.unlocked ||= ["pyrebound"];
      if (state.profile.level >= 5 && !state.profile.unlocked.includes("ashen-guard")) state.profile.unlocked.push("ashen-guard");
      if (state.profile.level >= 10 && !state.profile.unlocked.includes("obsidian-choir")) state.profile.unlocked.push("obsidian-choir");
      saveGuestProfile();
      renderOperatorOptions();
      renderLocalCatalog();
      renderInventory();
      updateProfileUI();
      hudToast((won ? "VITÓRIA" : "PARTIDA FINALIZADA") + " · +" + xpEarned + " XP · +" + creditsEarned + " CINDER", 5000);
    } else {
      hudToast("PARTIDA FINALIZADA", 3500);
    }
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
  state.practiceBots?.dispose();
  state.practiceBots = null;
  state.scythes?.dispose();
  state.scythes = null;
  state.firearms?.dispose();
  state.firearms = null;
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
  refreshAccount();
}

async function logout() {
  if (state.running) exitGame();
  $("dashboard").classList.add("hidden");
  $("profile-strip").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  $("auth-username").value = state.profile?.username || "";
  renderOperatorOptions();
  state.menuPreview?.setCharacter(state.profile?.character || "pyrebound");
  toast("PERFIL CONVIDADO · SALVO NESTE NAVEGADOR");
}

function bindUI() {
  $("login-btn").addEventListener("click", beginGuestSession);
  $("register-btn").addEventListener("click", beginGuestSession);
  $("auth-username").addEventListener("keydown", event => {
    if (event.key === "Enter") beginGuestSession();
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
  $("practice-btn").addEventListener("click", () => { audio.startMusic(); startPractice(); });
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
  $("operator-select").addEventListener("change", event => {
    const selected = event.target.value;
    if (!(state.profile?.unlocked || ["pyrebound"]).includes(selected)) {
      event.target.value = state.profile?.character || "pyrebound";
      toast("OPERADOR BLOQUEADO · DESBLOQUEIE NO ARSENAL");
      return;
    }
    state.menuPreview?.setCharacter(selected);
  });
}

function initialize() {
  bindUI();
  const saved = loadGuestProfile();
  $("auth-username").value = saved.nickname || "PYREBOUND";
  state.profile = { ...saved, username: saved.nickname, rank: "EMBER", rating: 1000 };
  state.menuPreview = createOperatorPreview($("operator-preview"));
  renderOperatorOptions();
  state.menuPreview.setCharacter(state.profile.character);
  $("server-status").title = "Perfil convidado local · multiplayer sem conta";
  renderLocalCatalog();
  refreshLeaderboard();
}

initialize();