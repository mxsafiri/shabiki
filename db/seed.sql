-- Reference data. Safe to re-run.
insert into artifact_designs (id, name, nation) values
  ('ke-lion', 'Simba wa Harambee', 'Kenya'),
  ('tz-twiga', 'Twiga wa Kilimanjaro', 'Tanzania'),
  ('ug-crane', 'The Crested Crane', 'Uganda'),
  ('ng-eagle', 'Super Eagle', 'Nigeria'),
  ('sn-lion', 'Lion of Teranga', 'Senegal'),
  ('ma-lion', 'Atlas Lion', 'Morocco'),
  ('ci-tembo', 'The Elephant', 'Ivory Coast'),
  ('eg-ahram', 'The Pyramids', 'Egypt'),
  ('gh-star', 'Black Star', 'Ghana'),
  ('pamoja', 'Pamoja Shield', 'Kenya · Tanzania · Uganda')
on conflict (id) do update set name = excluded.name, nation = excluded.nation;

insert into claim_counters (design_id, rarity)
select d.id, r.rarity from artifact_designs d cross join (values ('common'), ('rare'), ('epic'), ('legendary')) r(rarity)
on conflict do nothing;

insert into clubs (id, name, kind, city) values
  ('lounge', 'Mashabiki Lounge', 'lounge', null),
  ('yanga', 'Young Africans SC', 'team', 'Dar es Salaam'),
  ('simba', 'Simba SC', 'team', 'Dar es Salaam'),
  ('azam', 'Azam FC', 'team', 'Dar es Salaam'),
  ('tz', 'Tanzania', 'nation', null), ('ke', 'Kenya', 'nation', null), ('ug', 'Uganda', 'nation', null),
  ('ng', 'Nigeria', 'nation', null), ('sn', 'Senegal', 'nation', null), ('ma', 'Morocco', 'nation', null),
  ('eg', 'Egypt', 'nation', null), ('gh', 'Ghana', 'nation', null), ('ci', 'Ivory Coast', 'nation', null)
on conflict (id) do nothing;

-- Stadium Rush countries (keep in step with games/stadium-rush/js/sim/nations.js)
insert into game_nations (code, name, sort) values
  ('tz', 'Tanzania', 1), ('ke', 'Kenya', 2), ('ug', 'Uganda', 3), ('ng', 'Nigeria', 4), ('gh', 'Ghana', 5),
  ('za', 'South Africa', 6), ('ma', 'Morocco', 7), ('sn', 'Senegal', 8), ('eg', 'Egypt', 9), ('cm', 'Cameroon', 10)
on conflict (code) do nothing;

-- Stadium Rush Fan Credit policies (small, skill-based, capped at GAME_FC_DAILY_CAP a day; edit or switch off here)
insert into game_reward_policies (code, label, kind, threshold, fc) values
  ('run_5000',  'for a 5,000-point run',     'run_score',     5000, 5),
  ('run_10000', 'for a 10,000-point run',    'run_score',    10000, 10),
  ('battle_ft', 'for playing a full National Battle', 'battle_finish', 0, 5),
  ('battle_win','for winning a National Battle for your nation', 'battle_win', 0, 10)
on conflict (code) do nothing;
