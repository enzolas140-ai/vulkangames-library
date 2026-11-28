INSERT OR IGNORE INTO cosmetic_catalog
  (item_id, display_name, item_type, rarity, price_credits, preview_model, preview_thumbnail, metadata_json, is_default, enabled)
VALUES
  ('scythe.hellfire', 'Coração do Inferno', 'scythe_skin', 'epic', 450, NULL, NULL, '{"accent":"#ff4d19","core":"#ffc06a","material":"dark-forged"}', 0, 1),
  ('scythe.voidglass', 'Vidro do Vazio', 'scythe_skin', 'rare', 650, NULL, NULL, '{"accent":"#54d8ff","core":"#c2f4ff","material":"obsidian"}', 0, 1),
  ('scythe.primordial', 'Fenda Primordial', 'scythe_skin', 'primordial', 2200, NULL, NULL, '{"accent":"#ffc46a","core":"#fff3bd","material":"ancient-gold"}', 0, 1),
  ('character.pyrebound.raider', 'Saqueador Pyrebound', 'character_skin', 'rare', 600, NULL, NULL, '{"faction":"pyrebound","accent":"#ff642d"}', 0, 1),
  ('character.choir.warden', 'Sentinela do Coro', 'character_skin', 'epic', 1150, NULL, NULL, '{"faction":"obsidian-choir","accent":"#62dfff"}', 0, 1),
  ('character.ashen.veteran', 'Veterano Ashen', 'character_skin', 'legendary', 1450, NULL, NULL, '{"faction":"ashen-guard","accent":"#c4a16b"}', 0, 1),
  ('weapon.ember.cinderline', 'Cinderline', 'weapon_skin', 'rare', 500, NULL, NULL, '{"accent":"#ff6a33","weapon":"ember-rifle"}', 0, 1),
  ('weapon.obsidian.deepcore', 'Núcleo Abissal', 'weapon_skin', 'epic', 950, NULL, NULL, '{"accent":"#55d8ef","weapon":"obsidian-rail"}', 0, 1),
  ('banner.primordial.sigil', 'Selo da Forja', 'banner', 'legendary', 850, NULL, NULL, '{"accent":"#ffb35d"}', 0, 1),
  ('finisher.magma.breaker', 'Ruptura Magmática', 'finisher', 'epic', 1200, NULL, NULL, '{"effect":"magma-burst"}', 0, 1),
  ('emote.ashfall.salute', 'Saudação da Cinza', 'emote', 'uncommon', 250, NULL, NULL, '{"emote":"ashfall-salute"}', 0, 1);
