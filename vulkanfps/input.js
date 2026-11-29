'use strict';

const movementApi = globalThis.VulkanMovement ||
  (typeof module !== 'undefined' && module.exports ? require('./movement.js') : null);
if (!movementApi) throw new Error('Load movement.js before input.js');

const ACTIONS = Object.freeze(['fire', 'jump', 'slide', 'dash', 'aim']);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function applyRadialDeadzone(x, y, deadZone = 0.12) {
  const length = Math.hypot(x, y);
  if (length <= deadZone) return { x: 0, y: 0 };
  const magnitude = Math.min(1, (length - deadZone) / (1 - deadZone));
  return { x: (x / length) * magnitude, y: (y / length) * magnitude };
}

function createInputState(options = {}) {
  return {
    active: false,
    pointerLocked: false,
    sensitivity: clamp(options.sensitivity ?? 0.0018, 0.0002, 0.01),
    deadZone: clamp(options.deadZone ?? 0.12, 0, 0.45),
    keys: new Set(),
    previousKeyboard: {},
    previousActions: {},
    mouse: { fire: false, aim: false, lookX: 0, lookY: 0 },
    joystick: { pointerId: null, x: 0, y: 0 },
    look: { pointerId: null, lastX: 0, lastY: 0, deltaX: 0, deltaY: 0 },
    touchActions: { fire: false, jump: false, slide: false, dash: false, aim: false },
    gamepad: {
      forward: 0, strafe: 0, lookX: 0, lookY: 0,
      fire: false, aim: false, jump: false, slide: false, dash: false,
      reloadPressed: false, interactPressed: false, weaponSlot: null,
    },
    pulses: { reload: false, interact: false, nextWeapon: false, weaponDelta: 0 },
  };
}

function setKey(state, code, down) {
  if (!state || !code) return;
  if (down) state.keys.add(code);
  else state.keys.delete(code);
}

function setMouseButton(state, button, down) {
  if (button === 0) state.mouse.fire = Boolean(down);
  if (button === 2) state.mouse.aim = Boolean(down);
  const key = button === 0 ? 'Mouse0' : button === 2 ? 'Mouse2' : null;
  if (key) setKey(state, key, down);
}

function startJoystick(state, pointerId, clientX, clientY, rect) {
  if (state.joystick.pointerId !== null) return false;
  state.joystick.pointerId = pointerId;
  updateJoystick(state, pointerId, clientX, clientY, rect);
  return true;
}

function updateJoystick(state, pointerId, clientX, clientY, rect) {
  if (state.joystick.pointerId !== pointerId) return false;
  const radiusX = Math.max(1, rect.width * 0.36);
  const radiusY = Math.max(1, rect.height * 0.36);
  const dx = (clientX - (rect.left + rect.width / 2)) / radiusX;
  const dy = (clientY - (rect.top + rect.height / 2)) / radiusY;
  const stick = applyRadialDeadzone(dx, dy, state.deadZone);
  state.joystick.x = stick.x;
  state.joystick.y = -stick.y;
  return true;
}

function endJoystick(state, pointerId) {
  if (state.joystick.pointerId !== pointerId) return false;
  state.joystick.pointerId = null;
  state.joystick.x = 0;
  state.joystick.y = 0;
  return true;
}

function startLook(state, pointerId, clientX, clientY) {
  if (state.look.pointerId !== null) return false;
  state.look.pointerId = pointerId;
  state.look.lastX = clientX;
  state.look.lastY = clientY;
  return true;
}

function updateLook(state, pointerId, clientX, clientY) {
  if (state.look.pointerId !== pointerId) return false;
  state.look.deltaX += clientX - state.look.lastX;
  state.look.deltaY += clientY - state.look.lastY;
  state.look.lastX = clientX;
  state.look.lastY = clientY;
  return true;
}

function endLook(state, pointerId) {
  if (state.look.pointerId !== pointerId) return false;
  state.look.pointerId = null;
  state.look.lastX = 0;
  state.look.lastY = 0;
  return true;
}

function addMouseLook(state, movementX, movementY, pointerLocked) {
  if (!pointerLocked || !state.active) return false;
  state.mouse.lookX += Number(movementX) || 0;
  state.mouse.lookY += Number(movementY) || 0;
  return true;
}

function setTouchAction(state, action, pressed) {
  if (!ACTIONS.includes(action)) return false;
  state.touchActions[action] = Boolean(pressed);
  if (pressed && action === 'jump') state.pulses.jump = true;
  return true;
}

function setGamepadState(state, gamepad) {
  if (!gamepad) {
    state.gamepad = createInputState().gamepad;
    return;
  }
  const axis = (index) => Number.isFinite(gamepad.axes?.[index]) ? gamepad.axes[index] : 0;
  const button = (index) => Boolean(gamepad.buttons?.[index]?.pressed);
  const left = applyRadialDeadzone(axis(0), axis(1), state.deadZone);
  const right = applyRadialDeadzone(axis(2), axis(3), 0.16);
  state.gamepad = {
    forward: -left.y,
    strafe: left.x,
    lookX: right.x,
    lookY: right.y,
    jump: button(0),
    dash: button(1),
    slide: button(2),
    fire: button(7),
    aim: button(6),
    reloadPressed: button(4),
    interactPressed: button(3),
    weaponSlot: button(5) ? 1 : null,
  };
}

function sampleInput(state) {
  const keyboard = movementApi.readKeyboardInput(state.keys, state.previousKeyboard);
  state.previousKeyboard = keyboard.nextInputState;

  let forward = clamp(keyboard.forward + state.joystick.y + state.gamepad.forward, -1, 1);
  let strafe = clamp(keyboard.strafe + state.joystick.x + state.gamepad.strafe, -1, 1);
  const length = Math.hypot(forward, strafe);
  if (length > 1) {
    forward /= length;
    strafe /= length;
  }

  const jumpHeld = keyboard.jumpHeld || state.touchActions.jump || state.gamepad.jump;
  const crouchHeld = keyboard.crouchHeld || state.touchActions.slide || state.gamepad.slide;
  const dashHeld = state.keys.has('KeyQ') || state.touchActions.dash || state.gamepad.dash;
  const fireHeld = keyboard.fireHeld || state.mouse.fire || state.touchActions.fire || state.gamepad.fire;
  const aimHeld = keyboard.aimHeld || state.mouse.aim || state.touchActions.aim || state.gamepad.aim;
  const previous = state.previousActions;
  const output = {
    forward, strafe,
    jumpHeld,
    jumpPressed: jumpHeld && !previous.jumpHeld,
    crouchHeld,
    slidePressed: crouchHeld && !previous.crouchHeld,
    dashHeld,
    dashPressed: dashHeld && !previous.dashHeld,
    sprintHeld: keyboard.sprintHeld,
    fireHeld,
    aimHeld,
    reloadPressed: keyboard.reloadPressed || state.pulses.reload || state.gamepad.reloadPressed,
    interactPressed: keyboard.interactPressed || state.pulses.interact || state.gamepad.interactPressed,
    weaponSlot: keyboard.weaponSlot ?? state.gamepad.weaponSlot,
    lookX: state.mouse.lookX + state.look.deltaX + state.gamepad.lookX * 14,
    lookY: state.mouse.lookY + state.look.deltaY + state.gamepad.lookY * 14,
    weaponDelta: state.pulses.weaponDelta,
  };

  state.previousActions = { jumpHeld, crouchHeld, dashHeld };
  state.mouse.lookX = 0;
  state.mouse.lookY = 0;
  state.look.deltaX = 0;
  state.look.deltaY = 0;
  state.pulses = { reload: false, interact: false, nextWeapon: false, weaponDelta: 0 };
  return output;
}

function releaseAll(state) {
  state.keys.clear();
  state.mouse.fire = false;
  state.mouse.aim = false;
  state.joystick = { pointerId: null, x: 0, y: 0 };
  state.look = { pointerId: null, lastX: 0, lastY: 0, deltaX: 0, deltaY: 0 };
  state.touchActions = { fire: false, jump: false, slide: false, dash: false, aim: false };
  state.gamepad = createInputState().gamepad;
  state.pulses = { reload: false, interact: false, nextWeapon: false, weaponDelta: 0 };
  state.previousActions = {};
  state.previousKeyboard = {};
}

function bindInputControls(state, elements, documentRef = globalThis.document, navigatorRef = globalThis.navigator) {
  if (!documentRef || !elements?.canvas) throw new Error('A document and game canvas are required');
  const canvas = elements.canvas;
  const cleanups = [];
  const listen = (target, name, callback, options) => {
    if (!target?.addEventListener) return;
    target.addEventListener(name, callback, options);
    cleanups.push(() => target.removeEventListener(name, callback, options));
  };
  const isTyping = target => target && (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  );

  listen(documentRef, 'keydown', event => {
    if (!state.active || isTyping(event.target)) return;
    setKey(state, event.code, true);
    if ([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyR', 'KeyE',
      'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
      'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab',
    ].includes(event.code)) event.preventDefault();
  });
  listen(documentRef, 'keyup', event => setKey(state, event.code, false));
  listen(documentRef, 'wheel', event => {
    if (!state.active) return;
    const overArena = documentRef.pointerLockElement === canvas ||
      event.target === canvas || canvas.contains?.(event.target);
    if (!overArena) return;
    event.preventDefault();
    state.pulses.weaponDelta = clamp(state.pulses.weaponDelta + Math.sign(event.deltaY || 0), -5, 5);
  }, { passive: false });
  listen(documentRef, 'mousemove', event => {
    addMouseLook(state, event.movementX, event.movementY, documentRef.pointerLockElement === canvas);
  });
  listen(documentRef, 'mousedown', event => {
    if (!state.active) return;
    setMouseButton(state, event.button, true);
  });
  listen(documentRef, 'mouseup', event => {
    setMouseButton(state, event.button, false);
  });
  listen(documentRef, 'pointerlockchange', () => {
    state.pointerLocked = documentRef.pointerLockElement === canvas;
  });
  listen(documentRef, 'pointerlockerror', () => {
    state.pointerLocked = false;
  });
  listen(documentRef, 'contextmenu', event => {
    if (state.active) event.preventDefault();
  });
  listen(globalThis, 'blur', () => releaseAll(state));
  listen(documentRef, 'visibilitychange', () => {
    if (documentRef.hidden) releaseAll(state);
  });

  listen(canvas, 'click', () => {
    if (!state.active || matchMedia('(pointer: coarse)').matches) return;
    if (documentRef.pointerLockElement !== canvas && typeof canvas.requestPointerLock === 'function') {
      try {
        const result = canvas.requestPointerLock();
        if (result?.catch) result.catch(() => { state.pointerLocked = false; });
      } catch {
        state.pointerLocked = false;
      }
    }
  });

  const bindPointerSurface = (element, start, move, end) => {
    if (!element) return;
    listen(element, 'pointerdown', event => {
      if (!state.active) return;
      event.preventDefault();
      start(event);
      try { element.setPointerCapture(event.pointerId); } catch {}
    });
    listen(element, 'pointermove', event => {
      move(event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(element, type, event => end(event));
    }
  };

  bindPointerSurface(elements.joystick,
    event => startJoystick(state, event.pointerId, event.clientX, event.clientY, elements.joystick.getBoundingClientRect()),
    event => updateJoystick(state, event.pointerId, event.clientX, event.clientY, elements.joystick.getBoundingClientRect()),
    event => endJoystick(state, event.pointerId));

  bindPointerSurface(elements.lookZone,
    event => startLook(state, event.pointerId, event.clientX, event.clientY),
    event => updateLook(state, event.pointerId, event.clientX, event.clientY),
    event => endLook(state, event.pointerId));

  for (const [action, element] of Object.entries(elements.actions || {})) {
    if (!ACTIONS.includes(action) || !element) continue;
    bindPointerSurface(element,
      event => setTouchAction(state, action, true),
      () => {},
      () => setTouchAction(state, action, false));
  }
  for (const [action, element] of Object.entries(elements.pulses || {})) {
    if (!element) continue;
    listen(element, 'pointerdown', event => {
      if (!state.active) return;
      event.preventDefault();
      if (action === 'reload') state.pulses.reload = true;
      if (action === 'interact') state.pulses.interact = true;
      if (action === 'nextWeapon') state.pulses.nextWeapon = true;
    });
  }

  return {
    setActive(active) {
      state.active = Boolean(active);
      if (!state.active) {
        releaseAll(state);
        if (documentRef.pointerLockElement === canvas && documentRef.exitPointerLock) {
          try { documentRef.exitPointerLock(); } catch {}
        }
      }
    },
    updateGamepad() {
      const pads = typeof navigatorRef?.getGamepads === 'function' ? navigatorRef.getGamepads() : [];
      const pad = pads && [...pads].find(Boolean);
      setGamepadState(state, pad || null);
    },
    sample() {
      this.updateGamepad();
      return sampleInput(state);
    },
    destroy() {
      releaseAll(state);
      for (const cleanup of cleanups.splice(0)) cleanup();
    },
  };
}

const VulkanInput = {
  createInputState,
  setKey,
  setMouseButton,
  startJoystick,
  updateJoystick,
  endJoystick,
  startLook,
  updateLook,
  endLook,
  addMouseLook,
  setTouchAction,
  setGamepadState,
  sampleInput,
  releaseAll,
  bindInputControls,
};
if (typeof module !== 'undefined' && module.exports) module.exports = VulkanInput;
globalThis.VulkanInput = VulkanInput;