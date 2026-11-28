'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createMovementState,
  readKeyboardInput,
  horizontalSpeed,
  stepMovement,
} = require('../vulkanfps/rebuild/movement.js');

function run(state, input, seconds, world, hz = 120) {
  const frames = Math.ceil(seconds * hz);
  const dt = seconds / frames;
  const events = [];
  for (let i = 0; i < frames; i++) {
    const result = stepMovement(state, input, dt, world);
    events.push(...result.events);
  }
  return events;
}

test('keyboard layer maps WASD and independent gameplay actions', () => {
  const keys = new Set(['KeyW', 'KeyD', 'Space', 'KeyC', 'KeyQ', 'ShiftLeft', 'Mouse0']);
  const first = readKeyboardInput(keys);
  assert.equal(first.forward, 1);
  assert.equal(first.strafe, 1);
  assert.equal(first.jumpPressed, true);
  assert.equal(first.slidePressed, true);
  assert.equal(first.dashPressed, true);
  assert.equal(first.sprintHeld, true);
  assert.equal(first.fireHeld, true);

  const second = readKeyboardInput(keys, first.nextInputState);
  assert.equal(second.jumpPressed, false);
  assert.equal(second.slidePressed, false);
  assert.equal(second.dashPressed, false);
});

test('diagonal WASD is normalized and ground acceleration reaches a stable run speed', () => {
  const state = createMovementState();
  run(state, { forward: 1, strafe: 1 }, 1.4);
  const speed = horizontalSpeed(state);
  assert.ok(speed > 8.3 && speed < 9.0, 'diagonal speed was ' + speed);
  assert.ok(Math.abs(state.vx + state.vz) < 0.05);
});

test('ground friction decelerates the player when no movement key is held', () => {
  const state = createMovementState();
  run(state, { forward: 1 }, 1.2);
  const before = horizontalSpeed(state);
  run(state, {}, 0.5);
  const after = horizontalSpeed(state);
  assert.ok(before > 7);
  assert.ok(after < 0.2, 'player retained ' + after + ' m/s after releasing input');
});

test('air acceleration adds directional speed without erasing existing momentum', () => {
  const state = createMovementState({ grounded: false, y: 3, vy: 0, vx: 5, vz: 0 });
  run(state, { forward: 1 }, 0.45);
  assert.ok(state.vz < -2, 'forward air velocity was ' + state.vz);
  assert.ok(state.vx > 4.5, 'air control destroyed strafe momentum: ' + state.vx);
});

test('holding jump performs chained bunny hops after landing', () => {
  const state = createMovementState();
  const events = run(state, { jumpHeld: true }, 1.5);
  assert.ok(events.filter(event => event === 'jump').length >= 2);
  assert.ok(events.includes('land'));
});

test('slide preserves momentum, lowers the capsule and ends cleanly', () => {
  const state = createMovementState({ vx: 0, vz: -10 });
  const result = stepMovement(state, { crouchHeld: true, slidePressed: true, forward: 1 }, 1 / 120);
  assert.equal(state.sliding, true);
  assert.equal(state.crouched, true);
  assert.ok(horizontalSpeed(state) >= 10);
  assert.ok(result.events.includes('slide-start'));

  const ended = run(state, { crouchHeld: false, forward: 0 }, 1.1);
  assert.equal(state.sliding, false);
  assert.ok(ended.includes('slide-end'));
});

test('directional dash is immediate, spends energy and enforces cooldown', () => {
  const state = createMovementState();
  const result = stepMovement(state, { forward: 1, dashPressed: true }, 1 / 120);
  assert.ok(result.events.includes('dash'));
  assert.ok(state.vz < -20);
  assert.equal(state.energy, 72);
  assert.ok(state.dashCooldown > 1);

  stepMovement(state, { dashPressed: true }, 1 / 120);
  assert.ok(state.energy > 72 && state.energy < 72.3, 'energy regenerates slowly, but dash must remain on cooldown');
});

test('world resolver can stop movement and report floor/ceiling contacts', () => {
  const state = createMovementState({ vx: 20, vy: -8, grounded: false, y: 0.05 });
  const world = {
    resolveMotion(position, delta, capsule) {
      assert.equal(capsule.crouched, false);
      return { x: Math.min(0.1, position.x + delta.x), y: 0, z: position.z + delta.z, grounded: true, hitCeiling: false };
    },
  };
  stepMovement(state, {}, 1 / 120, world);
  assert.ok(state.x <= 0.1);
  assert.equal(state.grounded, true);
  assert.equal(state.vy, 0);
});

test('movement caps a long frame to prevent huge displacement after tab switching', () => {
  const state = createMovementState();
  stepMovement(state, { forward: 1 }, 0.5);
  assert.ok(Math.abs(state.z) < 0.5);
});
