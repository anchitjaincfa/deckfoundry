CREATE TABLE IF NOT EXISTS df_schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS df_players(
 id text PRIMARY KEY, token_hash text NOT NULL UNIQUE, data jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS df_shops(
 id text PRIMARY KEY CHECK(id<>'demo'), token_hash text NOT NULL UNIQUE, data jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), expires_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS df_quotes(
 id text PRIMARY KEY, player_id text NOT NULL REFERENCES df_players(id) ON DELETE CASCADE,
 shop_id text NOT NULL REFERENCES df_shops(id) ON DELETE CASCADE,
 input jsonb NOT NULL, quote jsonb NOT NULL, used boolean NOT NULL DEFAULT false,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS df_requests(
 id text PRIMARY KEY, player_id text NOT NULL REFERENCES df_players(id) ON DELETE CASCADE,
 shop_id text NOT NULL REFERENCES df_shops(id) ON DELETE CASCADE, quote_id text NOT NULL UNIQUE,
 idem_key text NOT NULL, body_hash text NOT NULL,
 status text NOT NULL CHECK(status IN ('requested','accepted','rejected','fulfilled','cancelled','released')),
 pickup_code text NOT NULL, display_handle text NOT NULL DEFAULT '',
 quote jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(player_id,shop_id,idem_key), UNIQUE(shop_id,pickup_code)
);
CREATE TABLE IF NOT EXISTS df_rates(bucket text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS df_request_shop ON df_requests(shop_id,status);
CREATE INDEX IF NOT EXISTS df_request_player ON df_requests(player_id,status);
CREATE INDEX IF NOT EXISTS df_quote_expiry ON df_quotes(expires_at);
CREATE INDEX IF NOT EXISTS df_player_expiry ON df_players(expires_at);
CREATE INDEX IF NOT EXISTS df_shop_expiry ON df_shops(expires_at);
CREATE INDEX IF NOT EXISTS df_rate_expiry ON df_rates(expires_at);
