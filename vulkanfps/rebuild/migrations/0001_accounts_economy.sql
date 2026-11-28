PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  credits INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0),
  season_id TEXT NOT NULL DEFAULT 'caldera-preseason',
  rating INTEGER NOT NULL DEFAULT 1000 CHECK (rating >= 0),
  rank_tier TEXT NOT NULL DEFAULT 'EMBER',
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  deaths INTEGER NOT NULL DEFAULT 0 CHECK (deaths >= 0),
  assists INTEGER NOT NULL DEFAULT 0 CHECK (assists >= 0),
  playtime_seconds INTEGER NOT NULL DEFAULT 0 CHECK (playtime_seconds >= 0),
  is_banned INTEGER NOT NULL DEFAULT 0 CHECK (is_banned IN (0,1)),
  ban_until INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  last_seen_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_players_leaderboard
  ON players(season_id, rating DESC, wins DESC, kills DESC);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  expires_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_sessions_player
  ON sessions(player_id, expires_at);

CREATE TABLE IF NOT EXISTS auth_attempts (
  attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username_key TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  succeeded INTEGER NOT NULL CHECK (succeeded IN (0,1)),
  attempted_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_auth_attempts_window
  ON auth_attempts(username_key, ip_hash, attempted_at DESC);

CREATE TABLE IF NOT EXISTS cosmetic_catalog (
  item_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (
    item_type IN ('scythe_skin','weapon_skin','character_skin','gloves','banner','finisher','emote')
  ),
  rarity TEXT NOT NULL CHECK (rarity IN ('common','uncommon','rare','epic','legendary','primordial')),
  price_credits INTEGER NOT NULL DEFAULT 0 CHECK (price_credits >= 0),
  preview_model TEXT,
  preview_thumbnail TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS player_inventory (
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES cosmetic_catalog(item_id),
  obtained_from TEXT NOT NULL,
  obtained_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (player_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_player
  ON player_inventory(player_id, obtained_at DESC);

CREATE TABLE IF NOT EXISTS player_loadout (
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  loadout_slot TEXT NOT NULL CHECK (
    loadout_slot IN ('character','melee','primary','secondary','gloves','banner','finisher','emote')
  ),
  item_id TEXT NOT NULL REFERENCES cosmetic_catalog(item_id),
  equipped_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (player_id, loadout_slot)
);

CREATE TABLE IF NOT EXISTS wallet_ledger (
  transaction_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  delta_credits INTEGER NOT NULL CHECK (delta_credits <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reason TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(player_id, reference_id)
);

CREATE INDEX IF NOT EXISTS idx_wallet_history
  ON wallet_ledger(player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  map_id TEXT NOT NULL,
  season_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','active','finished','abandoned')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  winning_team TEXT,
  result_hash TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_matches_season
  ON matches(season_id, ended_at DESC);

CREATE TABLE IF NOT EXISTS match_participants (
  match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(player_id),
  team TEXT,
  kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  deaths INTEGER NOT NULL DEFAULT 0 CHECK (deaths >= 0),
  assists INTEGER NOT NULL DEFAULT 0 CHECK (assists >= 0),
  damage_dealt INTEGER NOT NULL DEFAULT 0 CHECK (damage_dealt >= 0),
  objective_score INTEGER NOT NULL DEFAULT 0 CHECK (objective_score >= 0),
  xp_earned INTEGER NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  credits_earned INTEGER NOT NULL DEFAULT 0 CHECK (credits_earned >= 0),
  rating_before INTEGER NOT NULL DEFAULT 1000,
  rating_after INTEGER NOT NULL DEFAULT 1000,
  placement INTEGER,
  PRIMARY KEY (match_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_match_participants_player
  ON match_participants(player_id, match_id);

CREATE TABLE IF NOT EXISTS match_reports (
  report_id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL REFERENCES players(player_id),
  reported_id TEXT NOT NULL REFERENCES players(player_id),
  category TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  status TEXT NOT NULL DEFAULT 'open'
);

CREATE INDEX IF NOT EXISTS idx_match_reports_status
  ON match_reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS game_config (
  config_key TEXT PRIMARY KEY,
  config_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT OR IGNORE INTO cosmetic_catalog
  (item_id, display_name, item_type, rarity, price_credits, preview_model, preview_thumbnail, metadata_json, is_default, enabled)
VALUES
  ('scythe.ember.default', 'Brasa Inicial', 'scythe_skin', 'common', 0, 'models/scythes/ember-default.glb', 'images/cosmetics/ember-default.webp', '{"glow":"ember","trail":"short"}', 1, 1),
  ('character.ashen.default', 'Guarda da Caldeira', 'character_skin', 'common', 0, 'models/characters/ashen-guard.glb', 'images/cosmetics/ashen-guard.webp', '{"faction":"ashen-guard"}', 1, 1),
  ('banner.caldera.default', 'Brasão da Caldeira', 'banner', 'common', 0, null, 'images/cosmetics/banner-caldera.webp', '{"faction":"neutral"}', 1, 1);
