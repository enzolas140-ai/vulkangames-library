'use strict';

const DEFAULT_CONFIG = Object.freeze({
  walkSpeed: 8.6,
  sprintSpeed: 12.2,
  crouchSpeed: 4.3,
  groundAcceleration: 13.5,
  airAcceleration: 5.2,
  airWishSpeed: 8.1,
  groundFriction: 7.4,
  slideFriction: 1.15,
  stopSpeed: 2.4,
  gravity: 24,
  jumpVelocity: 9.4,
  jumpBufferSeconds: 0.13,
  coyoteSeconds: 0.1,
  autoBhop: true,
  slideStartSpeed: 6.8,
  slideDuration: 0.82,
  slideBoost: 1.035,
  slideAcceleration: 1.4,
  dashSpeed: 21.5,
  dashDuration: 0.16,
  dashCooldown: 1.05,
  dashEnergyCost: 28,
  maxEnergy: 100,
  energyRegen: 17,
});

const EPSILON = 1e-6;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function createMovementState(overrides = {}) {
  return {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    yaw: 0,
    grounded: true,
    coyoteTime: DEFAULT_CONFIG.coyoteSeconds,
    jumpBuffer: 0,
    sliding: false,
    crouched: false,
    slideTime: 0,
    dashTime: 0,
    dashCooldown: 0,
    energy: DEFAULT_CONFIG.maxEnergy,
    ...overrides,
  };
}

function readKeyboardInput(keys, previous = {}) {
  const has = code => keys.has(code);
  const forward = (has('KeyW') || has('ArrowUp') ? 1 : 0) -
    (has('KeyS') || has('ArrowDown') ? 1 : 0);
  const strafe = (has('KeyD') || has('ArrowRight') ? 1 : 0) -
    (has('KeyA') || has('ArrowLeft') ? 1 : 0);
  const jumpHeld = has('Space');
  const crouchHeld = has('KeyC') || has('ControlLeft');
  const dashHeld = has('KeyQ');
  return {
    forward, strafe,
    jumpHeld,
    jumpPressed: jumpHeld && !previous.jumpHeld,
    crouchHeld,
    slidePressed: crouchHeld && !previous.crouchHeld,
    dashHeld,
    dashPressed: dashHeld && !previous.dashHeld,
    sprintHeld: has('ShiftLeft') || has('ShiftRight'),
    fireHeld: has('Mouse0'),
    aimHeld: has('Mouse2'),
    reloadPressed: has('KeyR') && !previous.reloadHeld,
    interactPressed: has('KeyE') && !previous.interactHeld,
    weaponSlot: has('Digit1') ? 0 : has('Digit2') ? 1 : has('Digit3') ? 2 : has('Digit4') ? 3 : has('Digit5') ? 4 : null,
    nextInputState: {
      jumpHeld,
      crouchHeld,
      dashHeld,
      reloadHeld: has('KeyR'),
      interactHeld: has('KeyE'),
    },
  };
}

function horizontalSpeed(state) {
  return Math.hypot(state.vx, state.vz);
}

function accelerate(state, wishX, wishZ, wishSpeed, acceleration, dt) {
  if (wishSpeed <= EPSILON) return;
  const currentSpeed = state.vx * wishX + state.vz * wishZ;
  const addSpeed = wishSpeed - currentSpeed;
  if (addSpeed <= 0) return;
  const amount = Math.min(acceleration * dt * wishSpeed, addSpeed);
  state.vx += wishX * amount;
  state.vz += wishZ * amount;
}

function applyFriction(state, friction, stopSpeed, dt) {
  const speed = horizontalSpeed(state);
  if (speed <= EPSILON) {
    state.vx = 0;
    state.vz = 0;
    return;
  }
  const control = Math.max(speed, stopSpeed);
  const nextSpeed = Math.max(0, speed - control * friction * dt);
  const scale = nextSpeed / speed;
  state.vx *= scale;
  state.vz *= scale;
}

function getWishDirection(input, yaw) {
  const forward = clamp(Number(input.forward) || 0, -1, 1);
  const strafe = clamp(Number(input.strafe) || 0, -1, 1);
  const length = Math.hypot(forward, strafe);
  if (length <= EPSILON) return { x: 0, z: 0, magnitude: 0 };

  const f = forward / Math.max(1, length);
  const s = strafe / Math.max(1, length);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  // Match Three.js camera yaw: camera-local -Z is forward.
  const x = -sin * f + cos * s;
  const z = -cos * f - sin * s;
  const norm = Math.hypot(x, z) || 1;
  return { x: x / norm, z: z / norm, magnitude: Math.min(1, length) };
}

function defaultResolveMotion(position, delta) {
  const next = {
    x: position.x + delta.x,
    y: position.y + delta.y,
    z: position.z + delta.z,
    grounded: false,
    hitCeiling: false,
  };
  if (next.y <= 0) {
    next.y = 0;
    next.grounded = true;
  }
  return next;
}

/**
 * Advance movement by one simulation step.
 * world.resolveMotion(position, delta, capsule) may replace the default floor-only resolver.
 * The caller should feed this function a fixed timestep (recommended: 1/120 second).
 */
function stepMovement(state, input, dt, world = {}, config = DEFAULT_CONFIG) {
  const step = clamp(dt, 0, 1 / 30);
  if (step <= 0) return { state, events: [] };

  const events = [];
  const wasGrounded = state.grounded;
  state.dashCooldown = Math.max(0, state.dashCooldown - step);
  state.jumpBuffer = input.jumpPressed ? config.jumpBufferSeconds :
    Math.max(0, state.jumpBuffer - step);
  state.coyoteTime = state.grounded ? config.coyoteSeconds :
    Math.max(0, state.coyoteTime - step);
  state.energy = Math.min(config.maxEnergy, state.energy + config.energyRegen * step);

  const wish = getWishDirection(input, state.yaw);
  let speed = horizontalSpeed(state);

  if (input.slidePressed && state.grounded && !state.sliding && speed >= config.slideStartSpeed) {
    state.sliding = true;
    state.slideTime = config.slideDuration;
    state.vx *= config.slideBoost;
    state.vz *= config.slideBoost;
    events.push('slide-start');
  }

  if (input.dashPressed && state.dashCooldown <= 0 && state.energy >= config.dashEnergyCost) {
    const dashX = wish.magnitude > EPSILON ? wish.x : Math.sin(state.yaw);
    const dashZ = wish.magnitude > EPSILON ? wish.z : -Math.cos(state.yaw);
    state.vx = dashX * config.dashSpeed;
    state.vz = dashZ * config.dashSpeed;
    state.dashTime = config.dashDuration;
    state.dashCooldown = config.dashCooldown;
    state.energy -= config.dashEnergyCost;
    state.sliding = false;
    events.push('dash');
  }

  if (state.dashTime > 0) {
    state.dashTime = Math.max(0, state.dashTime - step);
  } else {
    speed = horizontalSpeed(state);
    if (state.sliding) {
      state.slideTime = Math.max(0, state.slideTime - step);
      applyFriction(state, config.slideFriction, config.stopSpeed, step);
      if (wish.magnitude > EPSILON) {
        accelerate(state, wish.x, wish.z, config.sprintSpeed, config.slideAcceleration, step);
      }
      if (state.slideTime <= 0 || horizontalSpeed(state) < 3.8) {
        state.sliding = false;
        events.push('slide-end');
      }
    } else if (state.grounded) {
      if (wish.magnitude <= EPSILON) {
        applyFriction(state, config.groundFriction, config.stopSpeed, step);
      } else {
        const maxSpeed = input.crouchHeld ? config.crouchSpeed :
          input.sprintHeld ? config.sprintSpeed : config.walkSpeed;
        applyFriction(state, config.groundFriction * (input.crouchHeld ? 1.2 : 1), config.stopSpeed, step);
        accelerate(state, wish.x, wish.z, maxSpeed * wish.magnitude, config.groundAcceleration, step);
      }
    } else if (wish.magnitude > EPSILON) {
      accelerate(state, wish.x, wish.z,
        Math.min(config.sprintSpeed, config.airWishSpeed) * wish.magnitude,
        config.airAcceleration, step);
    }
  }

  state.crouched = Boolean(input.crouchHeld || state.sliding);

  const canJump = state.grounded || state.coyoteTime > 0;
  const shouldJump = state.jumpBuffer > 0 || (config.autoBhop && input.jumpHeld);
  if (canJump && shouldJump && state.dashTime <= 0) {
    state.vy = config.jumpVelocity;
    state.grounded = false;
    state.coyoteTime = 0;
    state.jumpBuffer = 0;
    state.sliding = false;
    state.crouched = Boolean(input.crouchHeld);
    events.push('jump');
  }

  if (!state.grounded) state.vy -= config.gravity * step;
  else state.vy = Math.max(0, state.vy);

  const position = { x: state.x, y: state.y, z: state.z };
  const delta = { x: state.vx * step, y: state.vy * step, z: state.vz * step };
  const capsule = { crouched: state.crouched, sliding: state.sliding };
  const result = typeof world.resolveMotion === 'function'
    ? world.resolveMotion(position, delta, capsule)
    : defaultResolveMotion(position, delta);

  state.x = Number.isFinite(result.x) ? result.x : state.x;
  state.y = Number.isFinite(result.y) ? result.y : state.y;
  state.z = Number.isFinite(result.z) ? result.z : state.z;

  if (result.hitCeiling && state.vy > 0) state.vy = 0;
  state.grounded = Boolean(result.grounded);
  if (state.grounded) {
    if (!wasGrounded) events.push('land');
    state.y = Math.max(0, state.y);
    state.vy = 0;
    state.coyoteTime = config.coyoteSeconds;
  }
  return { state, events };
}

const VulkanMovement = {
  DEFAULT_CONFIG,
  createMovementState,
  readKeyboardInput,
  horizontalSpeed,
  stepMovement,
};
if (typeof module !== 'undefined' && module.exports) module.exports = VulkanMovement;
globalThis.VulkanMovement = VulkanMovement;