CREATE TABLE IF NOT EXISTS websocket_tickets (
  ticket_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ws_tickets_expiry ON websocket_tickets(expires_at, consumed_at);
