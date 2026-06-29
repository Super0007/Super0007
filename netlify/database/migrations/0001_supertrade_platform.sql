CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  username text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL DEFAULT 'demo-only',
  referral_code text NOT NULL UNIQUE,
  is_admin boolean NOT NULL DEFAULT false,
  main_balance numeric(14,2) NOT NULL DEFAULT 0,
  trading_balance numeric(14,2) NOT NULL DEFAULT 0,
  withdrawable_balance numeric(14,2) NOT NULL DEFAULT 0,
  first_trade_at timestamp,
  last_withdrawal_date text,
  uplines jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deposits (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  amount numeric(14,2) NOT NULL,
  hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'approved',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS withdrawals (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  amount numeric(14,2) NOT NULL,
  address text NOT NULL,
  status text NOT NULL DEFAULT 'approved',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS signals (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  signal_date text NOT NULL,
  session text NOT NULL,
  direction text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trades (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  signal_id integer REFERENCES signals(id),
  amount numeric(14,2) NOT NULL,
  profit numeric(14,2) NOT NULL,
  direction text NOT NULL,
  status text NOT NULL DEFAULT 'closed',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rewards (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  source_user_id integer REFERENCES users(id),
  level integer NOT NULL,
  reward_type text NOT NULL,
  amount numeric(14,2) NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  id serial PRIMARY KEY,
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);
