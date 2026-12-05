BEGIN;

CREATE TABLE users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password text NOT NULL,
  balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  otp_secret text
);

CREATE TABLE sessions (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  expires timestamptz NOT NULL
);
CREATE INDEX sessions_by_user ON sessions(user_id);

CREATE TABLE resets (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  expires timestamptz NOT NULL
);

CREATE TABLE otp_pending (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  secret text NOT NULL,
  expires timestamptz NOT NULL
);

CREATE TABLE otp_used (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  step bigint NOT NULL
);

CREATE TABLE providers (
  id text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true
);

CREATE TABLE services (
  id text PRIMARY KEY,
  provider_id text REFERENCES providers(id),
  external_service_id text,
  names jsonb NOT NULL CHECK (jsonb_typeof(names) = 'object'),
  category text NOT NULL,
  rate_per_1000 bigint NOT NULL CHECK (rate_per_1000 >= 0),
  min_quantity integer NOT NULL CHECK (min_quantity > 0),
  max_quantity integer NOT NULL CHECK (max_quantity >= min_quantity),
  trial boolean NOT NULL DEFAULT false,
  enabled boolean NOT NULL DEFAULT true,
  CHECK ((provider_id IS NULL) = (external_service_id IS NULL))
);

CREATE TABLE payment_transactions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  method text NOT NULL,
  gateway_reference text,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(method, gateway_reference)
);

CREATE TABLE payment_events (
  method text NOT NULL,
  event_id text NOT NULL,
  payment_id uuid NOT NULL REFERENCES payment_transactions(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(method, event_id)
);

CREATE TABLE orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  service_id text NOT NULL REFERENCES services(id),
  provider_id text REFERENCES providers(id),
  external_order_id text,
  request_key text,
  target text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  cost bigint NOT NULL CHECK (cost >= 0),
  trial boolean NOT NULL DEFAULT false CHECK (NOT trial OR cost = 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'partial', 'canceled')),
  delivered integer CHECK (delivered BETWEEN 0 AND quantity),
  refunded bigint NOT NULL DEFAULT 0 CHECK (refunded BETWEEN 0 AND cost),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE(user_id, request_key),
  UNIQUE(provider_id, external_order_id)
);
CREATE UNIQUE INDEX orders_one_trial_per_user ON orders(user_id) WHERE trial;
CREATE INDEX orders_by_user ON orders(user_id, created_at DESC);

CREATE TABLE ledger (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  order_id uuid REFERENCES orders(id),
  payment_id uuid REFERENCES payment_transactions(id),
  kind text NOT NULL CHECK (kind IN ('topup', 'order', 'refund')),
  amount bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'topup' AND payment_id IS NOT NULL AND order_id IS NULL AND amount > 0)
      OR (kind = 'order' AND order_id IS NOT NULL AND payment_id IS NULL AND amount < 0)
      OR (kind = 'refund' AND order_id IS NOT NULL AND payment_id IS NULL AND amount > 0)),
  UNIQUE(payment_id),
  UNIQUE(order_id, kind)
);
CREATE INDEX ledger_by_user ON ledger(user_id, created_at DESC);

CREATE TABLE order_jobs (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  run_at timestamptz NOT NULL,
  claim uuid,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);
CREATE INDEX order_jobs_due ON order_jobs(run_at);

CREATE TABLE tickets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  order_id uuid REFERENCES orders(id),
  subject text NOT NULL CHECK (length(subject) BETWEEN 3 AND 120),
  message text NOT NULL CHECK (length(message) BETWEEN 5 AND 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reviews (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  message text NOT NULL CHECK (length(message) BETWEEN 5 AND 400),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_recent ON reviews(created_at DESC);

CREATE FUNCTION settle_order(p_order uuid, p_claim uuid, p_status text, p_delivered integer)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  current_order orders%ROWTYPE;
  refund bigint;
BEGIN
  PERFORM 1 FROM order_jobs WHERE order_id = p_order AND claim = p_claim FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT * INTO STRICT current_order FROM orders WHERE id = p_order FOR UPDATE;
  IF current_order.status <> 'in_progress' THEN RETURN false; END IF;
  IF p_status IS NULL OR p_status NOT IN ('completed', 'partial', 'canceled') OR p_delivered IS NULL
    OR p_delivered NOT BETWEEN 0 AND current_order.quantity
    OR (p_status = 'completed' AND p_delivered <> current_order.quantity)
    OR (p_status = 'partial' AND p_delivered IN (0, current_order.quantity)) THEN
    RAISE EXCEPTION 'invalid provider settlement';
  END IF;

  refund := current_order.cost - round(current_order.cost::numeric * p_delivered / current_order.quantity)::bigint;
  UPDATE orders SET status = p_status, delivered = p_delivered, refunded = refund, finished_at = now() WHERE id = p_order;
  IF refund > 0 THEN
    UPDATE users SET balance = balance + refund WHERE id = current_order.user_id;
    INSERT INTO ledger(id, user_id, order_id, kind, amount)
      VALUES ('refund:' || p_order::text, current_order.user_id, p_order, 'refund', refund);
  END IF;
  DELETE FROM order_jobs WHERE order_id = p_order;
  RETURN true;
END;
$$;

COMMIT;
