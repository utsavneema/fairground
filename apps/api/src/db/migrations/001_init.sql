-- Money is BIGINT minor units (100 = 1.00 credit). Balances can never go negative.

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL UNIQUE CHECK (username = lower(username)),
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wallets (
  user_id    uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  balance    bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Append-only. The unique key makes every credit idempotent: a bet can be paid at most once.
CREATE TABLE ledger_entries (
  id            bigserial PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('signup_bonus', 'faucet', 'bet', 'win')),
  amount        bigint NOT NULL CHECK (amount <> 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  ref_type      text NOT NULL,
  ref_id        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, ref_type, ref_id)
);
CREATE INDEX ledger_entries_user_idx ON ledger_entries (user_id, id DESC);

CREATE TABLE game_settings (
  game       text PRIMARY KEY CHECK (game IN ('crash', 'dice')),
  enabled    boolean NOT NULL DEFAULT true,
  min_bet    bigint NOT NULL CHECK (min_bet > 0),
  max_bet    bigint NOT NULL,
  house_edge numeric(5, 4) NOT NULL CHECK (house_edge >= 0 AND house_edge <= 0.2),
  config     jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_bet >= min_bet)
);

-- Surge hash chain: seeds[0] is the published terminating hash, round k plays seeds[k].
CREATE TABLE crash_chains (
  id               serial PRIMARY KEY,
  terminating_hash text NOT NULL,
  salt             text NOT NULL,
  length           integer NOT NULL CHECK (length > 0),
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX crash_chains_single_active ON crash_chains (active) WHERE active;

CREATE TABLE crash_seeds (
  chain_id integer NOT NULL REFERENCES crash_chains (id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  seed     text NOT NULL,
  PRIMARY KEY (chain_id, position)
);

CREATE TABLE crash_rounds (
  id              bigserial PRIMARY KEY,
  chain_id        integer NOT NULL REFERENCES crash_chains (id),
  chain_position  integer NOT NULL CHECK (chain_position > 0),
  status          text NOT NULL CHECK (status IN ('betting', 'running', 'crashed')),
  house_edge      numeric(5, 4) NOT NULL,
  crash_point     numeric(16, 2) NOT NULL CHECK (crash_point >= 1),
  betting_ends_at timestamptz NOT NULL,
  started_at      timestamptz,
  crashed_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chain_id, chain_position)
);
CREATE INDEX crash_rounds_crashed_idx ON crash_rounds (id DESC) WHERE status = 'crashed';

CREATE TABLE crash_bets (
  id                 bigserial PRIMARY KEY,
  round_id           bigint NOT NULL REFERENCES crash_rounds (id),
  user_id            uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  amount             bigint NOT NULL CHECK (amount > 0),
  auto_cashout       numeric(16, 2) CHECK (auto_cashout > 1),
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cashed_out', 'lost')),
  cashout_multiplier numeric(16, 2),
  payout             bigint CHECK (payout >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  settled_at         timestamptz,
  UNIQUE (round_id, user_id)
);
CREATE INDEX crash_bets_round_status_idx ON crash_bets (round_id, status);

-- Dice commit/reveal: the player sees sha256(server_seed) before betting; rotating reveals it.
CREATE TABLE dice_seeds (
  id               bigserial PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  server_seed      text NOT NULL,
  server_seed_hash text NOT NULL,
  client_seed      text NOT NULL,
  nonce            integer NOT NULL DEFAULT 0 CHECK (nonce >= 0),
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  revealed_at      timestamptz
);
CREATE UNIQUE INDEX dice_seeds_single_active ON dice_seeds (user_id) WHERE active;

CREATE TABLE dice_bets (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seed_id    bigint NOT NULL REFERENCES dice_seeds (id) ON DELETE CASCADE,
  nonce      integer NOT NULL,
  amount     bigint NOT NULL CHECK (amount > 0),
  target     integer NOT NULL CHECK (target BETWEEN 2 AND 98),
  direction  text NOT NULL CHECK (direction IN ('over', 'under')),
  roll       numeric(5, 2) NOT NULL,
  multiplier numeric(12, 4) NOT NULL,
  payout     bigint NOT NULL CHECK (payout >= 0),
  won        boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seed_id, nonce)
);
CREATE INDEX dice_bets_user_idx ON dice_bets (user_id, id DESC);
