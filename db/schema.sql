-- =========================================================
-- Mashabiki database schema (Postgres 16 / Neon)
-- Apply with: npm run db:migrate   (reads DATABASE_URL)
-- Safe to re-run: every statement is IF NOT EXISTS.
-- =========================================================
create extension if not exists pgcrypto;

-- ---------- People and logins ----------
-- One row per phone number. A person can be a fan, a partner team member and/or Mashabiki staff.
create table if not exists users (
  id          uuid primary key default gen_random_uuid(),
  phone       text unique not null,            -- E.164, e.g. +255754123456
  is_staff    boolean not null default false,
  staff_role  text check (staff_role in ('reviewer', 'finance', 'owner')),
  created_at  timestamptz not null default now()
);

-- Username + password sign-in (phone is optional until codes by WhatsApp/SMS are live)
alter table users alter column phone drop not null;
alter table users add column if not exists password_hash text;

create table if not exists login_attempts (
  id          bigserial primary key,
  kind        text not null check (kind in ('login', 'signup')),
  handle      text not null,
  ip          text,
  ok          boolean not null,
  created_at  timestamptz not null default now()
);
create index if not exists login_attempts_handle_idx on login_attempts (handle, created_at desc);
create index if not exists login_attempts_ip_idx on login_attempts (ip, created_at desc);

create table if not exists fans (
  user_id         uuid primary key references users(id) on delete cascade,
  handle          text unique not null check (handle ~ '^[a-z0-9_.]{3,16}$'),
  team            text not null,
  fan_code        text unique not null,        -- MSB-XXXXXX
  points          integer not null default 0,
  credit_fc       integer not null default 0,  -- fan level; never spent
  pending_fc      integer not null default 0,  -- earned from packs, waiting to be collected
  created_at      timestamptz not null default now()
);

-- One-time SMS codes (only a hash is stored)
create table if not exists otp_codes (
  id          bigserial primary key,
  phone       text not null,
  code_hash   text not null,
  purpose     text not null default 'login',
  attempts    smallint not null default 0,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists otp_codes_phone_idx on otp_codes (phone, created_at desc);
-- How the code was sent, and from which IP (rate limit per network against SMS-pumping fraud)
alter table otp_codes add column if not exists channel text not null default 'sms' check (channel in ('whatsapp', 'sms'));
alter table otp_codes add column if not exists ip text;
create index if not exists otp_codes_ip_idx on otp_codes (ip, created_at desc);

-- Sessions: the browser holds a random token in an HttpOnly cookie; we store its hash
create table if not exists sessions (
  token_hash  text primary key,
  user_id     uuid not null references users(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists sessions_user_idx on sessions (user_id);

-- ---------- Artifacts (collectible cards) ----------
create table if not exists artifact_designs (
  id      text primary key,                    -- e.g. 'kenya-lion'
  name    text not null,
  nation  text not null
);

-- Claim numbers: one counter per design + rarity. №1–3 Founder, 4–10 Top 10, 11–100 OG, 101–1000 Early.
create table if not exists claim_counters (
  design_id  text not null references artifact_designs(id),
  rarity     text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  next_no    integer not null default 1,
  primary key (design_id, rarity)
);

create table if not exists cards (
  id                uuid primary key default gen_random_uuid(),
  design_id         text not null references artifact_designs(id),
  rarity            text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  claim_no          integer not null,
  owner_id          uuid not null references users(id),
  first_claimer_id  uuid not null references users(id),   -- stays forever, even after trades
  source            text not null check (source in ('pack', 'free_pack', 'challenge_reward', 'trade')),
  claimed_at        timestamptz not null default now(),
  unique (design_id, rarity, claim_no)
);
create index if not exists cards_owner_idx on cards (owner_id);

create table if not exists pack_purchases (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id),
  pack_type     text not null,
  amount_tzs    integer not null check (amount_tzs >= 0),
  status        text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  provider      text,                          -- mobile-money provider
  provider_ref  text unique,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);

create table if not exists trades (
  id           uuid primary key default gen_random_uuid(),
  from_user    uuid not null references users(id),
  to_user      uuid references users(id),
  give_card    uuid not null references cards(id),
  want_rarity  text,
  status       text not null default 'open' check (status in ('open', 'accepted', 'cancelled')),
  created_at   timestamptz not null default now(),
  closed_at    timestamptz
);

-- ---------- Partners ----------
create table if not exists partner_requests (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  type         text not null,
  city         text,
  phone        text not null,
  status       text not null default 'new' check (status in ('new', 'invited', 'declined')),
  checks       jsonb not null default '{}',    -- {licence, call, visit}
  reviewed_by  uuid references users(id),
  created_at   timestamptz not null default now()
);

create table if not exists partners (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  type         text not null,
  city         text not null,
  status       text not null default 'invited' check (status in ('invited', 'active', 'suspended')),
  payout_phone text,
  request_id   uuid references partner_requests(id),
  created_at   timestamptz not null default now()
);

create table if not exists partner_invites (
  code        text primary key,                -- e.g. KILI-2027
  partner_id  uuid not null references partners(id) on delete cascade,
  phone       text not null,                   -- only this phone can use it
  expires_at  timestamptz not null,
  used_at     timestamptz
);

create table if not exists partner_members (
  partner_id  uuid not null references partners(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner', 'counter')),
  primary key (partner_id, user_id)
);

create table if not exists offers (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references partners(id),
  title           text not null,
  category        text not null,
  level_fc        integer not null default 0,
  spots_per_week  integer not null check (spots_per_week > 0),
  challenge_type  text not null check (challenge_type in ('football_quiz', 'brand_quiz')),
  questions       jsonb not null default '[]',
  status          text not null default 'draft' check (status in ('draft', 'review', 'changes', 'rejected', 'live', 'paused', 'ended')),
  team_note       text,                        -- what the Mashabiki team told the partner
  regions         text[] not null default '{}',
  audience        text,
  submitted_at    timestamptz,
  reviewed_by     uuid references users(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists offers_status_idx on offers (status);

-- One try per fan per offer per day (skill challenge, never luck)
create table if not exists challenge_attempts (
  id        bigserial primary key,
  user_id   uuid not null references users(id),
  offer_id  uuid not null references offers(id),
  day       date not null default current_date,
  correct   smallint not null,
  won       boolean not null,
  at        timestamptz not null default now(),
  unique (user_id, offer_id, day)
);

create table if not exists vouchers (
  code        text primary key,                -- SHB-XXXX-00
  offer_id    uuid not null references offers(id),
  user_id     uuid not null references users(id),
  status      text not null default 'unused' check (status in ('unused', 'used', 'void')),
  issued_at   timestamptz not null default now(),
  used_at     timestamptz,
  checked_by  uuid references users(id)
);

create table if not exists payouts (
  id           uuid primary key default gen_random_uuid(),
  partner_id   uuid not null references partners(id),
  week_start   date not null,
  vouchers     integer not null,
  amount_tzs   integer not null,
  status       text not null default 'pending' check (status in ('pending', 'held', 'approved', 'paid')),
  hold_reason  text,
  approved_by  uuid references users(id),
  unique (partner_id, week_start)
);

-- ---------- Clubs ----------
create table if not exists clubs (
  id          text primary key,                -- team id or generated slug
  name        text not null,
  kind        text not null check (kind in ('team', 'nation', 'fan_club', 'lounge')),
  city        text,
  colors      text[] not null default '{}',
  created_by  uuid references users(id),
  created_at  timestamptz not null default now()
);
create table if not exists club_members (
  club_id    text not null references clubs(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (club_id, user_id)
);
create table if not exists club_messages (
  id       bigserial primary key,
  club_id  text not null references clubs(id) on delete cascade,
  user_id  uuid not null references users(id),
  body     text not null check (length(body) between 1 and 500),
  at       timestamptz not null default now()
);
create index if not exists club_messages_idx on club_messages (club_id, at desc);

-- ---------- Audit ----------
create table if not exists audit_log (
  id        bigserial primary key,
  actor_id  uuid references users(id),
  action    text not null,
  detail    jsonb not null default '{}',
  at        timestamptz not null default now()
);

-- ---------- Stadium Rush ----------
-- Game Points (scores, personal bests, leaderboards) are kept apart from Fan Credit. FC from the game is
-- only ever awarded by the server, from runs it has replayed itself, under the policies below.
alter table fans add column if not exists game_nation text;   -- the country a fan runs for in Stadium Rush

create table if not exists game_nations (
  code     text primary key,                  -- tz, ke, ...
  name     text not null,
  enabled  boolean not null default true,
  sort     smallint not null default 0
);

-- One row per run: practice runs start here (the server picks the seed), battle runs are written by the match server
create table if not exists game_runs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users(id) on delete cascade,
  kind           text not null check (kind in ('practice', 'battle')),
  nation         text not null references game_nations(code),
  seed           bigint not null,
  rules          smallint not null default 1,
  status         text not null default 'started' check (status in ('started', 'scored', 'rejected')),
  score          integer, distance integer, tokens integer, goals integer, best_combo integer, hits integer,
  inputs         integer,
  reject_reason  text,
  match_id       uuid,
  day            date not null default ((now() at time zone 'Africa/Dar_es_Salaam')::date),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index if not exists game_runs_board_idx on game_runs (day, score desc) where status = 'scored';
create index if not exists game_runs_user_idx on game_runs (user_id, started_at desc);
create index if not exists game_runs_nation_idx on game_runs (nation, day) where status = 'scored';

-- National Battles: two nations, equal team sizes, team score = sum of the server's scores
create table if not exists game_matches (
  id          uuid primary key default gen_random_uuid(),
  room        text unique not null,
  nation_a    text not null references game_nations(code),
  nation_b    text not null references game_nations(code),
  team_a      integer not null,
  team_b      integer not null,
  team_size   smallint not null,
  winner      text references game_nations(code),          -- null = draw
  seed        bigint not null,
  day         date not null default ((now() at time zone 'Africa/Dar_es_Salaam')::date),
  ended_at    timestamptz not null default now()
);
-- ranked = every player was signed in; only ranked battles count for the national league
alter table game_matches add column if not exists ranked boolean not null default false;
create index if not exists game_matches_day_idx on game_matches (day desc);
create table if not exists game_match_players (
  id         bigserial primary key,
  match_id   uuid not null references game_matches(id) on delete cascade,
  user_id    uuid references users(id) on delete set null,  -- null = guest
  name       text not null,
  nation     text not null references game_nations(code),
  score      integer not null,
  rank       smallint not null,
  finished   boolean not null default true                   -- false = left before full time
);
create index if not exists game_match_players_user_idx on game_match_players (user_id);

-- Fan Credit rewards for the game: configurable, capped per day, at most once per policy per fan per day
create table if not exists game_reward_policies (
  code        text primary key,
  label       text not null,
  kind        text not null check (kind in ('run_score', 'battle_finish', 'battle_win')),
  threshold   integer not null default 0,     -- run_score: minimum validated score
  fc          integer not null check (fc >= 0),
  active      boolean not null default true,
  campaign    text,                           -- e.g. 'afcon-2027'
  starts_at   timestamptz,
  ends_at     timestamptz
);
create table if not exists game_rewards (
  id          bigserial primary key,
  user_id     uuid not null references users(id) on delete cascade,
  policy      text not null references game_reward_policies(code),
  day         date not null,
  fc          integer not null,
  run_id      uuid references game_runs(id) on delete set null,
  match_id    uuid references game_matches(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, policy, day)               -- duplicate prevention
);
create index if not exists game_rewards_user_day_idx on game_rewards (user_id, day);
