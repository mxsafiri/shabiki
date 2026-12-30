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

-- ---------- Stadium Rush (3D football runner, national team battles) ----------
-- Scores are never taken from the browser: the server replays each run's input log with the same
-- simulation the game uses (games/stadium-rush/src/shared/sim.mjs) and stores the result.
create table if not exists rush_profiles (
  user_id     uuid primary key references users(id) on delete cascade,
  nation      text not null,
  best_score  integer not null default 0,
  runs        integer not null default 0,
  updated_at  timestamptz not null default now()
);
create table if not exists rush_matches (
  id          uuid primary key default gen_random_uuid(),
  nation_a    text not null,
  nation_b    text not null,
  size        smallint not null,                 -- players per side
  seed        text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'live' check (status in ('live', 'finished')),
  score_a     integer,
  score_b     integer,
  winner      text,                              -- nation code, or 'draw'
  campaign    text,
  created_at  timestamptz not null default now()
);
create index if not exists rush_matches_live on rush_matches (status, ends_at);
create table if not exists rush_runs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  nation        text not null,
  seed          text not null,
  match_id      uuid references rush_matches(id) on delete set null,
  status        text not null default 'started' check (status in ('started', 'finished', 'rejected')),
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  score         integer,
  distance      integer,
  tokens        integer,
  goals         integer,
  hits          integer,
  best_combo    integer,
  inputs        integer,
  reject_reason text,
  campaign      text
);
create index if not exists rush_runs_done on rush_runs (finished_at) where status = 'finished';
create index if not exists rush_runs_user on rush_runs (user_id, started_at desc);
create table if not exists rush_match_players (
  match_id    uuid not null references rush_matches(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  nation      text not null,
  handle      text not null,
  run_id      uuid references rush_runs(id) on delete set null,
  score       integer,                           -- official, from the replay
  live_d      real not null default 0,           -- live position reported by the game (display only)
  live_x      real not null default 0,
  live_y      real not null default 0,
  live_mode   text not null default 'run',
  live_score  integer not null default 0,
  seen_at     timestamptz not null default now(),
  primary key (match_id, user_id)
);
create table if not exists rush_queue (
  user_id    uuid primary key references users(id) on delete cascade,
  nation     text not null,
  handle     text not null,
  joined_at  timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  match_id   uuid references rush_matches(id) on delete set null
);
-- Fan Credit from Stadium Rush: one row per award, so every FC can be traced to a run and a rule
create table if not exists rush_rewards (
  id         bigserial primary key,
  user_id    uuid not null references users(id) on delete cascade,
  run_id     uuid references rush_runs(id) on delete set null,
  match_id   uuid references rush_matches(id) on delete set null,
  policy     text not null,
  day        date not null,
  n          smallint not null,                  -- 1..daily limit
  fc         integer not null check (fc > 0),
  created_at timestamptz not null default now(),
  unique (user_id, policy, day, n),
  unique (run_id, policy)
);

-- Sponsor ticket pools (e.g. 1,000 match tickets). Any pack can hold one; the server rolls it.
-- A pool awards nothing until its status is 'live' (sponsor signed, gaming licence in place).
create table if not exists ticket_pools (
  id         text primary key,
  title      text not null,
  total      integer not null check (total > 0),
  remaining  integer not null check (remaining >= 0),
  status     text not null default 'soon' check (status in ('soon', 'live', 'ended')),
  created_at timestamptz not null default now()
);

create table if not exists ticket_wins (
  code         text primary key,                -- TIX-XXXX-XXXX
  pool_id      text not null references ticket_pools(id),
  user_id      uuid not null references users(id),
  purchase_id  uuid not null unique references pack_purchases(id),
  status       text not null default 'unused' check (status in ('unused', 'used', 'void')),
  won_at       timestamptz not null default now()
);
create index if not exists ticket_wins_user_idx on ticket_wins (user_id);

-- Spot Kick online: one-on-one penalty shootouts between fans. The server holds both players' secret
-- choices for the current kick, adds the shot scatter, decides the result and keeps every kick.
create table if not exists pk_matches (
  id          uuid primary key default gen_random_uuid(),
  user_a      uuid not null references users(id) on delete cascade,   -- shoots first
  user_b      uuid not null references users(id) on delete cascade,
  nation_a    text not null,
  nation_b    text not null,
  handle_a    text not null,
  handle_b    text not null,
  kicks       jsonb not null default '[]',      -- [{ team, aim, shot, side, outcome, timeout }]
  pend_shot   jsonb,                            -- the shooter's aim for the current kick (hidden from the keeper)
  pend_side   smallint,                         -- the keeper's dive for the current kick (hidden from the shooter)
  turn_at     timestamptz not null,             -- when choosing opens for the current kick
  status      text not null default 'live' check (status in ('live', 'done')),
  winner      smallint,                         -- 0 = a, 1 = b
  reason      text,                             -- 'shootout' | 'forfeit'
  a_seen      timestamptz not null default now(),
  b_seen      timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists pk_matches_users_idx on pk_matches (user_a, user_b);

create table if not exists pk_queue (
  user_id    uuid primary key references users(id) on delete cascade,
  nation     text not null,
  handle     text not null,
  joined_at  timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  match_id   uuid references pk_matches(id) on delete set null
);

-- Spot Kick points: written once per fan when a live shootout ends (never for practice games,
-- which the phone decides). Win 30, loss 10, +5 per goal; leaving the match earns nothing.
create table if not exists pk_points (
  match_id   uuid not null references pk_matches(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  nation     text not null,
  points     int not null,
  won        boolean not null,
  goals      int not null,
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
create index if not exists pk_points_created on pk_points (created_at);

-- Business invite requests: the form on the site also records the caller's IP, to limit spam
alter table partner_requests add column if not exists ip text;
create index if not exists partner_requests_ip on partner_requests (ip, created_at);

-- Site mini-games (quiz, word scramble, memory): points saved once per game per day (East Africa time)
create table if not exists minigame_plays (
  user_id    uuid not null references users(id) on delete cascade,
  game       text not null,
  day        date not null,
  score      integer not null,
  points     integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, game, day)
);

-- App launch waitlist: phone numbers to text on launch day
create table if not exists waitlist (
  phone      text primary key,
  ip         text,
  created_at timestamptz not null default now()
);

-- Live counter: one row per browser (a random id kept on the device, no personal data).
-- "Live now" = seen in the last 2 minutes; "tapped in" = every browser that has ever opened Mashabiki.
create table if not exists visitors (
  id         text primary key,
  user_id    uuid references users(id) on delete set null,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
create index if not exists visitors_last_seen on visitors (last_seen);
