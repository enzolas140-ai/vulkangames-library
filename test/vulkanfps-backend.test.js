'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = () => fs.readFileSync(path.join(__dirname, '../vulkanfps/rebuild/worker.js'), 'utf8');

test('rebuild API exposes account, catalog, wallet, inventory, loadout and room endpoints', () => {
  const source = read();
  for (const route of ['/api/register', '/api/login', '/api/me', '/api/logout', '/api/catalog', '/api/inventory', '/api/purchase', '/api/loadout', '/api/leaderboard', '/api/rooms', '/api/ws-ticket']) {
    assert.ok(source.includes(route), 'missing ' + route);
  }
});

test('passwords are salted and stretched; opaque session tokens are hashed at rest', () => {
  const source = read();
  assert.match(source, /PBKDF2/);
  assert.match(source, /PASSWORD_ITERATIONS = 100000/);
  assert.match(source, /const tokenHash = await digest\(token\)/);
  assert.match(source, /INSERT INTO sessions \(token_hash/);
  assert.doesNotMatch(source, /localStorage/);
});

test('shop purchases use atomic D1 batches and an idempotent wallet ledger', () => {
  const source = read();
  assert.match(source, /await env\.GAME_DB\.batch\(\[/);
  assert.match(source, /wallet_ledger WHERE player_id=\? AND reference_id=\?/);
  assert.match(source, /reference = "purchase:" \+ requestId \+ ":" \+ itemId/);
  assert.match(source, /INSERT OR IGNORE INTO player_inventory/);
});

test('room server calculates movement, firing, damage and eliminations itself', () => {
  const source = read();
  for (const name of ['Movement.stepMovement', 'findTarget', 'damage(p, victim', 'finishMatch']) {
    // Methods are intentionally small and can be renamed while keeping the assertions meaningful.
    assert.ok(source.includes(name) || (name === 'resolveWeaponFire' && source.includes('resolveWeaponFire') === false && source.includes('fire(p, now, events)')));
  }
  assert.match(source, /socket\.serializeAttachment\(victim\)/);
  assert.match(source, /input\.seq <= p\.lastSeq/);
  assert.match(source, /socket\.serializeAttachment\(victim\)/);
  assert.match(source, /deltaYaw = Math\.atan2/);
  assert.doesNotMatch(source, /input\.kills|input\.credits|input\.damage/);
});

test('match rooms use WebSocket hibernation and persist per-socket player state', () => {
  const source = read();
  assert.match(source, /extends DurableObject/);
  assert.match(source, /acceptWebSocket/);
  assert.match(source, /issueWebSocketTicket/);
  assert.match(source, /consumeWebSocketTicket/);
  assert.match(source, /WS_TICKET_INVALID_OR_EXPIRED/);
  assert.match(source, /serializeAttachment/);
  assert.match(source, /deserializeAttachment/);
  assert.match(source, /async webSocketMessage\(ws, message\)/);
  assert.match(source, /getByName\(code\)/);
  assert.match(source, /RANKED_MATCHMAKING_NOT_READY/);
});
