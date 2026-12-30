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
  ('pamoja', 'Pamoja Shield', 'Kenya · Tanzania · Uganda'),
  -- Ligi Kuu set: one card per club
  ('lk-yanga', 'Young Africans', 'Tanzania'),
  ('lk-simba', 'Simba', 'Tanzania'),
  ('lk-azam', 'Azam', 'Tanzania'),
  ('lk-singida', 'Singida Black Stars', 'Tanzania'),
  ('lk-tra', 'TRA United', 'Tanzania'),
  ('lk-jkt', 'JKT Tanzania', 'Tanzania'),
  ('lk-pamba', 'Pamba Jiji', 'Tanzania'),
  ('lk-coastal', 'Coastal Union', 'Tanzania'),
  ('lk-dodoma', 'Dodoma Jiji', 'Tanzania'),
  ('lk-namungo', 'Namungo', 'Tanzania'),
  ('lk-mashujaa', 'Mashujaa', 'Tanzania'),
  ('lk-fountain', 'Fountain Gate', 'Tanzania'),
  ('lk-mbeya', 'Mbeya City', 'Tanzania'),
  ('lk-geita', 'Geita Gold', 'Tanzania'),
  ('lk-kagera', 'Kagera Sugar', 'Tanzania'),
  ('lk-polisi', 'Polisi Tanzania', 'Tanzania')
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

-- 1,000 match tickets. Stays 'soon' until the sponsor and licence are in; then: update ticket_pools set status = 'live' where id = 'match-1000'
insert into ticket_pools (id, title, total, remaining) values ('match-1000', 'Match tickets', 1000, 1000)
on conflict (id) do update set title = excluded.title;
