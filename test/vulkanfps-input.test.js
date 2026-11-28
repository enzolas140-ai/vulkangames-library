'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createInputState, setKey, setMouseButton, startJoystick, updateJoystick, endJoystick,
  startLook, updateLook, endLook, addMouseLook, setTouchAction, setGamepadState,
  sampleInput, releaseAll,
} = require('../vulkanfps/rebuild/input.js');

const rect = { left: 0, top: 0, width: 160, height: 160 };

test('keyboard WASD and actions produce correct unified input', () => {
  const state = createInputState();
  state.active = true;
  for (const code of ['KeyW', 'KeyA', 'Space', 'KeyC', 'KeyQ', 'ShiftLeft']) setKey(state, code, true);
  setMouseButton(state, 0, true);
  const input = sampleInput(state);
  assert.ok(input.forward > 0);
  assert.ok(input.strafe < 0);
  assert.equal(input.jumpPressed, true);
  assert.equal(input.slidePressed, true);
  assert.equal(input.dashPressed, true);
  assert.equal(input.fireHeld, true);
  assert.equal(input.sprintHeld, true);
  const next = sampleInput(state);
  assert.equal(next.jumpPressed, false);
  assert.equal(next.slidePressed, false);
  assert.equal(next.dashPressed, false);
});

test('desktop mouse buttons map primary fire and alternate aim without stuck state', () => {
  const state = createInputState();
  setMouseButton(state, 0, true);
  setMouseButton(state, 2, true);
  let sample = sampleInput(state);
  assert.equal(sample.fireHeld, true);
  assert.equal(sample.aimHeld, true);
  setMouseButton(state, 0, false);
  setMouseButton(state, 2, false);
  sample = sampleInput(state);
  assert.equal(sample.fireHeld, false);
  assert.equal(sample.aimHeld, false);
});

test('independent pointer ids allow joystick, look and fire at the same time', () => {
  const state = createInputState();
  state.active = true;
  assert.equal(startJoystick(state, 1, 80, 80, rect), true);
  assert.equal(startLook(state, 2, 230, 300), true);
  setTouchAction(state, 'fire', true);
  assert.equal(updateJoystick(state, 2, 150, 80, rect), false);
  assert.equal(updateLook(state, 1, 120, 80), false);
  assert.equal(updateJoystick(state, 1, 130, 80, rect), true);
  assert.equal(updateLook(state, 2, 270, 320), true);
  const input = sampleInput(state);
  assert.ok(input.strafe > 0.5);
  assert.equal(input.fireHeld, true);
  assert.equal(input.lookX, 40);
  assert.equal(input.lookY, 20);
  assert.equal(endJoystick(state, 1), true);
  assert.equal(endLook(state, 2), true);
  const released = sampleInput(state);
  assert.equal(released.strafe, 0);
});

test('pointer cancellation from an unrelated finger cannot release a different control', () => {
  const state = createInputState();
  startJoystick(state, 10, 80, 80, rect);
  startLook(state, 11, 200, 200);
  assert.equal(endJoystick(state, 11), false);
  assert.equal(endLook(state, 10), false);
  assert.equal(state.joystick.pointerId, 10);
  assert.equal(state.look.pointerId, 11);
});

test('radial dead zone suppresses accidental stick drift and clamps diagonal input', () => {
  const state = createInputState({ deadZone: 0.15 });
  startJoystick(state, 1, 80, 80, rect);
  updateJoystick(state, 1, 88, 80, rect);
  assert.equal(sampleInput(state).strafe, 0);
  updateJoystick(state, 1, 160, 0, rect);
  const input = sampleInput(state);
  assert.ok(Math.hypot(input.forward, input.strafe) <= 1.0001);
});

test('mouse look is ignored until the game canvas owns pointer lock', () => {
  const state = createInputState();
  state.active = true;
  assert.equal(addMouseLook(state, 50, 20, false), false);
  assert.equal(addMouseLook(state, 50, 20, true), true);
  const input = sampleInput(state);
  assert.equal(input.lookX, 50);
  assert.equal(input.lookY, 20);
});

test('gamepad dead zones and standard button mapping feed the same input layer', () => {
  const state = createInputState();
  setGamepadState(state, {
    axes: [0.8, -0.75, -0.5, 0.25],
    buttons: Array.from({ length: 8 }, (_, i) => ({ pressed: [0, 1, 6, 7].includes(i) })),
  });
  const input = sampleInput(state);
  assert.ok(input.forward > 0.5);
  assert.ok(input.strafe > 0.5);
  assert.equal(input.jumpPressed, true);
  assert.equal(input.dashPressed, true);
  assert.equal(input.aimHeld, true);
  assert.equal(input.fireHeld, true);
});

test('releaseAll prevents stuck movement and buttons after blur or focus loss', () => {
  const state = createInputState();
  setKey(state, 'KeyW', true);
  setMouseButton(state, 0, true);
  setTouchAction(state, 'dash', true);
  startJoystick(state, 1, 100, 100, rect);
  releaseAll(state);
  const input = sampleInput(state);
  assert.equal(input.forward, 0);
  assert.equal(input.fireHeld, false);
  assert.equal(input.dashHeld, false);
  assert.equal(state.joystick.pointerId, null);
});
