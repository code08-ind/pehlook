# 5. Database design

[Index](README.md) · Previous: [API design](04-API-Design.md) · Next: [Backend design](06-Backend-Design.md)

Supabase PostgreSQL 17, with the `vector` and `citext` extensions. The SQL blocks below run in order and form the first migration, `20270101100000_schema.sql`. The next one, `20270101100100_access.sql`, closes every table to the apps (section 14).

## 1. Rules

| Topic | Rule |
| --- | --- |
| Keys | UUIDs. The API creates time-ordered ones (UUIDv7); the database default is a fallback |
| Money | Whole paise in `bigint` |
| Length | Whole millimetres in `integer` |
| Time | `timestamptz`, always UTC |
| Fixed choices | `CHECK` lists, or an enum when several tables share it |
| Flexible data | `jsonb` only for data that isn't searched or joined |
| Photos | Never in the database; only a storage key |
| Deleting | User content is marked deleted, then removed by a job |

## 2. Overview

```mermaid
erDiagram
  users ||--o{ consents : gives
  users ||--o{ spaces : measures
  users ||--o{ owned_items : owns
  users ||--o{ scans : makes
  users ||--o{ previews : requests
  users ||--o{ lists : keeps
  shops ||--o{ offers : sells
  products ||--|{ product_variants : has
  products ||--o{ product_facts : "described by"
  product_variants ||--o{ offers : "priced in"
  offers ||--o{ qr_tags : "opened by"
  previews ||--|{ preview_items : shows
  previews ||--o{ preview_attempts : tries
  previews ||--o{ preview_participants : includes
  previews ||--o{ reality_checks : "judged by"
  spaces ||--o{ space_measurements : has
  spaces ||--o{ route_segments : "reached by"
  spaces ||--o{ layouts : arranged
  lists ||--o{ list_items : contains
  polls ||--|{ poll_options : offers
  polls ||--o{ poll_votes : collects
```

## 3. Shared types

```sql
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA extensions;

CREATE TYPE trust_label AS ENUM ('measured', 'confirmed', 'estimated', 'unknown');
CREATE TYPE check_verdict AS ENUM ('yes', 'no', 'unsure');
CREATE TYPE product_group AS ENUM (
  'clothing', 'jewellery', 'wearable', 'furniture', 'kitchen', 'decor',
  'appliance', 'vehicle', 'surface', 'shop_fitting', 'other'
);
CREATE TYPE preview_status AS ENUM (
  'queued', 'checking_input', 'generating', 'checking_output',
  'ready', 'declined', 'failed', 'cancelled'
);
```

## 4. People and consent

Supabase Auth keeps sign-in methods, codes and tokens in its own `auth` tables.

```sql
-- The same id as auth.users. No foreign key, because the emptied row outlives the sign-in account.
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email extensions.citext UNIQUE,
  display_name text,
  locale text NOT NULL DEFAULT 'en-IN',
  adult_declared_at timestamptz,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'deletion_pending', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  height_mm integer CHECK (height_mm BETWEEN 500 AND 2600),
  household_size smallint CHECK (household_size BETWEEN 1 AND 50),
  sizes jsonb NOT NULL DEFAULT '{}',
  style_preferences jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  push_token text UNIQUE,
  app_version text,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN
    ('preview_processing', 'improve_accuracy', 'style_recommendations', 'marketing')),
  policy_version text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz CHECK (withdrawn_at >= granted_at)
);
CREATE UNIQUE INDEX consents_one_active_idx
  ON consents (user_id, purpose) WHERE withdrawn_at IS NULL;
```

## 5. Shops and photos

```sql
CREATE TABLE shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone_e164 text,
  address text,
  sells text,
  opening_hours jsonb,
  languages text[] NOT NULL DEFAULT '{}',
  city text,
  latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'verified', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shops_location_idx ON shops (latitude, longitude) WHERE status = 'verified';

CREATE TABLE shop_members (
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'staff')),
  PRIMARY KEY (shop_id, user_id)
);

CREATE TABLE media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  owner_shop_id uuid REFERENCES shops(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN
    ('person', 'space', 'product', 'generated', 'reality', 'document')),
  storage_key text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  width_px integer CHECK (width_px > 0),
  height_px integer CHECK (height_px > 0),
  byte_size bigint CHECK (byte_size > 0),
  sha256 bytea,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'ready', 'rejected', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  deleted_at timestamptz,
  CHECK (num_nonnulls(owner_user_id, owner_shop_id) = 1)
);
CREATE INDEX media_assets_owner_idx ON media_assets (owner_user_id, created_at DESC);
CREATE INDEX media_assets_expiry_idx ON media_assets (expires_at) WHERE deleted_at IS NULL;
```

## 6. Products, facts and offers

```sql
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by_shop_id uuid REFERENCES shops(id) ON DELETE SET NULL,
  product_group product_group NOT NULL,
  name text NOT NULL,
  brand text,
  description text,
  visibility text NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_group_idx ON products (product_group) WHERE visibility = 'public';

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Standard',
  colour_name text,
  size_label text,
  UNIQUE (id, product_id),
  UNIQUE (product_id, label)
);

CREATE TABLE product_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  scheme text NOT NULL CHECK (scheme IN ('gtin', 'model_number')),
  value text NOT NULL
);
CREATE UNIQUE INDEX product_identifiers_gtin_idx
  ON product_identifiers (value) WHERE scheme = 'gtin';
CREATE INDEX product_identifiers_lookup_idx ON product_identifiers (scheme, value);

CREATE TABLE product_media (
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  variant_id uuid,
  view text NOT NULL DEFAULT 'front'
    CHECK (view IN ('front', 'back', 'side', 'detail', 'flat', 'label')),
  position smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, media_id),
  FOREIGN KEY (variant_id, product_id) REFERENCES product_variants (id, product_id) ON DELETE CASCADE
);

CREATE TABLE product_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id uuid,
  fact_key text NOT NULL,
  value_number numeric,
  value_text text,
  unit text,
  trust trust_label NOT NULL,
  source text NOT NULL CHECK (source IN
    ('maker', 'official_label', 'shop', 'user_tape', 'user_typed', 'phone_scan', 'ai')),
  observed_at timestamptz NOT NULL DEFAULT now(),
  replaced_at timestamptz,
  CHECK (num_nonnulls(value_number, value_text) = 1 OR trust = 'unknown'),
  CHECK (source NOT IN ('ai', 'phone_scan', 'user_typed') OR trust IN ('estimated', 'unknown')),
  FOREIGN KEY (variant_id, product_id) REFERENCES product_variants (id, product_id) ON DELETE CASCADE
);
CREATE INDEX product_facts_current_idx
  ON product_facts (product_id, fact_key) WHERE replaced_at IS NULL;

CREATE TABLE product_embeddings (
  media_id uuid PRIMARY KEY REFERENCES media_assets(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  model text NOT NULL,
  embedding extensions.vector(768) NOT NULL
);
CREATE INDEX product_embeddings_search_idx
  ON product_embeddings USING hnsw (embedding extensions.vector_cosine_ops);

CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  shop_id uuid REFERENCES shops(id) ON DELETE CASCADE,
  online_seller text,
  url text,
  price_paise bigint CHECK (price_paise >= 0),
  price_breakdown jsonb,
  stock_status text NOT NULL DEFAULT 'unknown'
    CHECK (stock_status IN ('in_stock', 'low', 'out', 'unknown')),
  stock_quantity integer CHECK (stock_quantity >= 0),
  is_affiliate boolean NOT NULL DEFAULT false,
  checked_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CHECK (num_nonnulls(shop_id, online_seller) = 1)
);
CREATE INDEX offers_variant_idx ON offers (variant_id, price_paise) WHERE archived_at IS NULL;
CREATE INDEX offers_shop_idx ON offers (shop_id) WHERE archived_at IS NULL;

CREATE TABLE qr_tags (
  code text PRIMARY KEY CHECK (length(code) >= 10),
  offer_id uuid NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz
);

CREATE TABLE scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('qr', 'barcode', 'photo', 'link', 'manual')),
  status text NOT NULL DEFAULT 'matching'
    CHECK (status IN ('matching', 'needs_choice', 'confirmed', 'no_match')),
  media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  offer_id uuid REFERENCES offers(id) ON DELETE SET NULL,
  candidates jsonb NOT NULL DEFAULT '[]',
  price_seen_paise bigint CHECK (price_seen_paise >= 0),
  scanned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scans_history_idx ON scans (user_id, scanned_at DESC);
```

## 7. Spaces and owned items

```sql
CREATE TABLE spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  shop_id uuid REFERENCES shops(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN
    ('room', 'cabinet', 'drawer', 'counter', 'wall', 'parking', 'car_boot', 'shop_floor')),
  name text NOT NULL,
  photo_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (num_nonnulls(user_id, shop_id) = 1)
);
CREATE INDEX spaces_user_idx ON spaces (user_id) WHERE deleted_at IS NULL;

CREATE TABLE space_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  measure_key text NOT NULL,
  value_mm integer NOT NULL CHECK (value_mm > 0),
  tolerance_mm integer NOT NULL CHECK (tolerance_mm >= 0),
  method text NOT NULL CHECK (method IN ('tape', 'phone_scan', 'typed')),
  trust trust_label NOT NULL,
  measured_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (space_id, measure_key),
  -- Only a tape measure is exact. A scan or a typed number alone never allows a yes.
  CHECK (method = 'tape' OR trust IN ('estimated', 'unknown'))
);

CREATE TABLE route_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position >= 0),
  kind text NOT NULL CHECK (kind IN ('gate', 'door', 'corridor', 'turn', 'stairs', 'lift', 'ramp')),
  width_mm integer NOT NULL CHECK (width_mm > 0),
  height_mm integer CHECK (height_mm > 0),
  depth_mm integer CHECK (depth_mm > 0),
  second_width_mm integer CHECK (second_width_mm > 0),
  tolerance_mm integer NOT NULL CHECK (tolerance_mm >= 0),
  method text NOT NULL CHECK (method IN ('tape', 'phone_scan', 'typed')),
  trust trust_label NOT NULL,
  UNIQUE (space_id, position),
  CHECK (method = 'tape' OR trust IN ('estimated', 'unknown')),
  CHECK (kind <> 'turn' OR second_width_mm IS NOT NULL),
  CHECK (kind <> 'lift' OR (height_mm IS NOT NULL AND depth_mm IS NOT NULL))
);

CREATE TABLE owned_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  product_group product_group NOT NULL,
  name text NOT NULL,
  facts jsonb NOT NULL DEFAULT '{}',
  photo_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  bill_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  purchased_on date,
  warranty_ends_on date,
  deleted_at timestamptz,
  CHECK (warranty_ends_on >= purchased_on)
);
CREATE INDEX owned_items_user_idx ON owned_items (user_id) WHERE deleted_at IS NULL;
```

## 8. Previews and checks

```sql
CREATE TABLE previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sponsor_shop_id uuid REFERENCES shops(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN
    ('person', 'space', 'fabric', 'outfit', 'occasion', 'redesign', 'ageing', 'surface')),
  status preview_status NOT NULL DEFAULT 'queued',
  subject_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  space_id uuid REFERENCES spaces(id) ON DELETE SET NULL,
  options jsonb NOT NULL DEFAULT '{}',
  result_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  guesses jsonb NOT NULL DEFAULT '[]',
  decline_reason text,
  quality_rules_version text,
  origin_label_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  deleted_at timestamptz,
  CHECK (status <> 'declined' OR decline_reason IS NOT NULL),
  CHECK (status <> 'ready' OR (completed_at IS NOT NULL AND quality_rules_version IS NOT NULL))
);
CREATE INDEX previews_user_idx ON previews (user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX previews_open_idx ON previews (created_at)
  WHERE status IN ('queued', 'checking_input', 'generating', 'checking_output');

CREATE TABLE preview_items (
  preview_id uuid NOT NULL REFERENCES previews(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 9),
  variant_id uuid NOT NULL REFERENCES product_variants(id),
  placement jsonb NOT NULL DEFAULT '{}',
  true_scale boolean NOT NULL DEFAULT false,
  PRIMARY KEY (preview_id, position)
);

CREATE TABLE preview_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preview_id uuid NOT NULL REFERENCES previews(id) ON DELETE CASCADE,
  attempt_number smallint NOT NULL CHECK (attempt_number BETWEEN 1 AND 3),
  method text NOT NULL CHECK (method IN ('place', 'generate', 'surface')),
  provider text NOT NULL,
  model text NOT NULL,
  scores jsonb NOT NULL DEFAULT '{}',
  passed boolean,
  cost_micro_usd bigint CHECK (cost_micro_usd >= 0),
  latency_ms integer CHECK (latency_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (preview_id, attempt_number)
);

CREATE TABLE preview_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preview_id uuid NOT NULL REFERENCES previews(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  invite_token_hash bytea NOT NULL UNIQUE,
  media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'approved', 'refused', 'withdrawn')),
  responded_at timestamptz,
  UNIQUE (preview_id, user_id),
  CHECK (status = 'invited' OR responded_at IS NOT NULL)
);

CREATE TABLE checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN
    ('fit', 'route', 'open_use', 'parking', 'compatibility', 'right_size', 'real_cost', 'safety')),
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  space_id uuid REFERENCES spaces(id) ON DELETE SET NULL,
  owned_item_id uuid REFERENCES owned_items(id) ON DELETE SET NULL,
  verdict check_verdict,
  weakest_trust trust_label NOT NULL,
  margin_mm integer,
  inputs jsonb NOT NULL,
  result jsonb NOT NULL,
  rules_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (verdict IS DISTINCT FROM 'yes' OR weakest_trust IN ('measured', 'confirmed')),
  CHECK (kind <> 'safety' OR verdict IS NULL)
);
CREATE INDEX checks_user_idx ON checks (user_id, created_at DESC);

CREATE TABLE layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]',
  preview_id uuid REFERENCES previews(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

## 9. Decisions

```sql
CREATE TABLE lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'favourites'
    CHECK (kind IN ('favourites', 'shortlist', 'wedding_kit', 'home_kit')),
  budget_paise bigint CHECK (budget_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lists_user_idx ON lists (user_id);

CREATE TABLE list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id),
  offer_id uuid REFERENCES offers(id) ON DELETE SET NULL,
  preview_id uuid REFERENCES previews(id) ON DELETE SET NULL,
  section text,
  state text NOT NULL DEFAULT 'considering'
    CHECK (state IN ('considering', 'rejected', 'bought')),
  bought_at timestamptz,
  UNIQUE (list_id, variant_id),
  CHECK ((state = 'bought') = (bought_at IS NOT NULL))
);

CREATE TABLE polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question text NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '7 days')
);

CREATE TABLE poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  preview_id uuid NOT NULL REFERENCES previews(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 3),
  UNIQUE (id, poll_id),
  UNIQUE (poll_id, position)
);

CREATE TABLE poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL,
  option_id uuid NOT NULL,
  voter_name text NOT NULL CHECK (length(voter_name) BETWEEN 1 AND 40),
  voter_key_hash bytea NOT NULL,
  comment text CHECK (length(comment) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, voter_key_hash),
  FOREIGN KEY (option_id, poll_id) REFERENCES poll_options (id, poll_id) ON DELETE CASCADE
);

CREATE TABLE gift_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  shared_preferences jsonb,
  responded_at timestamptz,
  expires_at timestamptz NOT NULL
);

CREATE TABLE reality_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preview_id uuid NOT NULL REFERENCES previews(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id),
  stage text NOT NULL CHECK (stage IN ('after_purchase', 'six_months')),
  photo_media_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  colour_match smallint NOT NULL CHECK (colour_match BETWEEN 1 AND 5),
  shape_match smallint NOT NULL CHECK (shape_match BETWEEN 1 AND 5),
  fit_match smallint CHECK (fit_match BETWEEN 1 AND 5),
  would_buy_again boolean,
  improvement_consent_id uuid REFERENCES consents(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (preview_id, variant_id, stage)
);

CREATE TABLE accuracy_scores (
  scope text NOT NULL CHECK (scope IN ('group', 'material', 'shop')),
  scope_key text NOT NULL,
  sample_size integer NOT NULL CHECK (sample_size >= 0),
  match_rate numeric(5, 4) NOT NULL CHECK (match_rate BETWEEN 0 AND 1),
  is_public boolean NOT NULL DEFAULT false,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, scope_key),
  CHECK (NOT is_public OR sample_size >= 20)
);
```

## 10. Billing, assistant and operations

```sql
CREATE TABLE shop_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  plan text NOT NULL,
  status text NOT NULL CHECK (status IN ('trial', 'active', 'past_due', 'cancelled')),
  included_previews integer NOT NULL CHECK (included_previews >= 0),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  provider_reference text UNIQUE,
  CHECK (period_end > period_start)
);
CREATE UNIQUE INDEX shop_subscriptions_one_live_idx
  ON shop_subscriptions (shop_id) WHERE status <> 'cancelled';

CREATE TABLE credit_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  shop_id uuid UNIQUE REFERENCES shops(id) ON DELETE CASCADE,
  -- Monthly allowance: free previews for shoppers, plan previews for shops. Reset each period.
  free_balance integer NOT NULL DEFAULT 0 CHECK (free_balance >= 0),
  -- Bought in packs. Never expires.
  paid_balance integer NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
  CHECK (num_nonnulls(user_id, shop_id) = 1)
);

CREATE TABLE credit_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
  change integer NOT NULL CHECK (change <> 0),
  bucket text NOT NULL CHECK (bucket IN ('free', 'paid')),
  reason text NOT NULL CHECK (reason IN
    ('monthly_free', 'pack_purchase', 'plan_allowance', 'preview_reserve',
     'preview_return', 'expiry', 'store_refund', 'support')),
  preview_id uuid REFERENCES previews(id) ON DELETE SET NULL,
  external_reference text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reason <> 'preview_reserve' OR change < 0),
  CHECK (reason <> 'preview_return' OR change > 0),
  CHECK (reason NOT IN ('monthly_free', 'plan_allowance', 'expiry') OR bucket = 'free'),
  CHECK (reason NOT IN ('pack_purchase', 'store_refund') OR bucket = 'paid')
);
CREATE UNIQUE INDEX credit_entries_once_per_preview_idx
  ON credit_entries (preview_id, reason)
  WHERE reason IN ('preview_reserve', 'preview_return');
CREATE INDEX credit_entries_account_idx ON credit_entries (account_id, created_at DESC);

CREATE TABLE assistant_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES assistant_threads(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  product_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assistant_messages_thread_idx ON assistant_messages (thread_id, created_at);

CREATE TABLE reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('reality_check', 'six_month_check', 'warranty')),
  subject_id uuid NOT NULL,
  due_at timestamptz NOT NULL,
  sent_at timestamptz,
  UNIQUE (kind, subject_id)
);
CREATE INDEX reminders_due_idx ON reminders (due_at) WHERE sent_at IS NULL;

CREATE TABLE data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('export', 'delete_account')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'running', 'done', 'failed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  topic text NOT NULL CHECK (topic IN ('scan', 'preview', 'size', 'other')),
  comment text CHECK (char_length(comment) <= 1000),
  screenshot_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  reply_wanted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE abuse_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('preview', 'product', 'shop', 'poll')),
  target_id uuid NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email extensions.citext NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('reviewer', 'support', 'admin')),
  totp_secret_encrypted bytea,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES staff_members(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'staff', 'system')),
  actor_id uuid,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_target_idx ON audit_events (target_type, target_id, created_at DESC);

CREATE TABLE idempotency_keys (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key uuid NOT NULL,
  route text NOT NULL,
  request_hash bytea NOT NULL,
  response_status smallint,
  response_body jsonb,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX outbox_events_waiting_idx ON outbox_events (created_at) WHERE published_at IS NULL;
```

**Added by later migrations**

| Migration | Adds |
| --- | --- |
| `20270102100000_sign_in.sql` | `rate_limits`, which counts requests and is emptied hourly. `users` and `user_profiles` rows appear by themselves when an email address is proven, and follow a changed address. `signed_in` tells a function who a token belongs to now, `take_turn` counts a request, and `save_me` changes an account |
| `20270103100000_consent.sql` | `give_consent`, `withdraw_consent` and `require_consent`, and triggers that ask for a live consent before a photo of a person or home, a preview or a try is saved |
| `20270104100000_media.sql` | `start_upload`, which makes a waiting photo once for each retry key, and `finish_upload`, which asks for consent again and points the row to the cleaned file |
| `20270105100000_catalog.sql` | `scans.draft`, one saved form for barcodes, `claim_key` for every request that is safe to repeat, `save_item`, `save_facts` and `confirm_scan_with_item` for a person's own items, and `match_products`, which finds names and model numbers that look alike |
| `20270106100000_preview_jobs.sql` | The `preview_paid` and `preview_free` queues, and the steps of a preview job: `start_preview`, `take_preview_job`, `continue_preview`, `begin_attempt`, `judge_attempt`, `finish_preview` and `end_preview` |
| `20270107100000_credits.sql` | `open_account`, which also starts a new month, `take_credit`, `read_credits`, `credit_accounts.free_month`, and triggers that keep balances equal to their entries and give a credit back. `credit_mismatches` runs every night |
| `20270108100000_lists.sql` | `create_list`, `put_list_item`, `priced_items`, `list_totals`, `list_doubts` (the Honest No) and `save_owned_item`; `list_items.added_at` and `owned_items.created_at` |
| `20270109100000_privacy.sql` | `file_deletions` and the triggers that fill it, `export_parts`, `delete_photo`, `delete_preview`, `ask_data_request`, `personal_data`, `erase_user` and `clean_up` |
| `20270110100000_phase_3_review.sql` | What the reviews found: one order for all locks, `drop_unused_photo`, `delete_owned_item`, `delete_scan`, `check_preview` and `is_repeat` |

## 11. Rules the database enforces

| Rule | How |
| --- | --- |
| No use of a photo without consent | Triggers on `media_assets`, `previews` and `preview_attempts`. They raise `PH001`, which the API sends as `CONSENT_REQUIRED` |
| A barcode names one product | Saved as 14 digits. Numbers that shops give out themselves (starting with 2) are refused, because two shops use the same one for different things |
| A fact's label follows from its source | `trust_of`, used by `save_facts` |
| People change only their own private items | `save_facts` and `add_item` raise `PH004`, which the API sends as `NOT_FOUND` |
| A retry key belongs to one request | `claim_key` raises `PH003`, which the API sends as `IDEMPOTENCY_CONFLICT` |
| One worker for each preview job | Each delivery has its own `run_key`, and every step refuses an older one with `PH002` |
| At most three tries | `begin_attempt`, which saves the try before any AI is called |
| A picture that did not pass is never shown | `finish_preview` |
| No new previews during a pause | The setting `previews_paused`. `start_preview` raises `PH005`, which the API sends as `PREVIEWS_PAUSED` |
| A preview that ended stays ended | Trigger on `previews`. It raises `PH002`, which the API sends as `WRONG_STATE` |
| Nobody has a password | Trigger on `auth.users` that empties it |
| No `yes` from weak evidence | `checks` constraint on `weakest_trust` |
| AI, phone scans and typed numbers can't claim to be exact | `product_facts`, `space_measurements` and `route_segments` constraints |
| Safety checks never give a verdict | `checks` constraint on `safety` |
| One vote each, and only for that poll's options | Unique key and paired foreign key on `poll_votes` |
| Polls last at most 7 days | `polls` constraint |
| A credit is taken and returned at most once | Unique index on `credit_entries` |
| A balance is the sum of its entries | Trigger on `credit_entries`: adding an entry is the way to change a balance, and entries never change |
| A preview without a picture costs nothing | Trigger on `previews`, for declined, failed and cancelled ones |
| No preview without a credit | `take_credit` raises `PH007`, which the API sends as `NO_CREDITS` |
| Neither balance goes below zero | `credit_accounts` constraints |
| Paid previews never expire | `credit_entries` constraint: `expiry` can only touch the free balance |
| Small samples are never public | `accuracy_scores` constraint |

A phone scan that the user confirms by tape is saved as method `tape`, with the tape value.

## 12. Standard fact names

| Group | `fact_key` values |
| --- | --- |
| All | `width_mm`, `height_mm`, `depth_mm`, `weight_g`, `material`, `colour_lab` |
| Clothing | `pattern_repeat_mm`, `fabric_width_mm`, `stretch` |
| Jewellery | `drop_mm`, `inner_diameter_mm`, `purity`, `stone` |
| Furniture | `seat_height_mm`, `seat_depth_mm`, `open_depth_mm`, `packed_width_mm` |
| Kitchen | `base_diameter_mm`, `capacity_ml`, `induction_ready` |
| Appliance | `air_gap_mm`, `door_swing_mm`, `energy_kwh_year`, `plug_type` |
| Vehicle | `width_with_mirrors_mm`, `door_open_mm`, `ground_clearance_mm`, `boot_width_mm` |
| Surface | `tile_width_mm`, `coverage_m2_per_unit` |

## 13. Keeping and deleting data

| Data | Kept for | Then |
| --- | --- | --- |
| Person photos | 90 days after last use, or until deleted | Removed from storage |
| Generated previews | Until the user deletes them | Removed from storage |
| Unfinished uploads | 24 hours | Removed |
| Gift requests and answers | 7 days after the answer, or until deleted | Row deleted |
| Sign-in codes | Handled by Supabase Auth; they stop working after 10 minutes | Removed by Supabase |
| Idempotency keys | 24 hours | Row deleted |
| Audit events | 1 year | Row deleted |
| Backups | 35 days | Overwritten |

These periods are proposals. A lawyer must confirm how a one-year retention duty fits with user deletion.

**Account deletion order**

1. Set `users.status` to `deletion_pending` and sign the person out everywhere.
2. Wait 3 minutes, so that no request that began before can still save something.
3. Delete every stored file. If one fails, nothing else is deleted, and it is tried again 5 minutes later.
4. In one transaction, by `erase_user`: delete the rows of every table that links to `users`, the person's own items, the `auth.users` row and their lines in the log of the sign-in service, which hold the email. Clear the email and name, and set the status to `deleted`. The empty row keeps `data_requests` valid. Mark the request `done` and write an audit event with no personal data.
5. Email the person that it is done, because only then is it true. The address is kept nowhere any more, so this is tried once.

**Files:** a file is put in `file_deletions` in the same transaction that stops using it, so a crash leaves none behind. A file that is saved before its row (`expect_file`) is deleted after an hour if no row names it.

## 14. Migrations and access

- Migrations are plain SQL in `supabase/migrations`, run by the Supabase tool. Applied files are never edited.
- Add columns and tables first, copy data in small batches, then remove old ones in a later release.
- Row-level security is on for every table, with no policies, so the apps can't read tables directly. A test fails if a table is missing it.
- The apps' two database roles, `anon` and `authenticated`, have no rights on any table, sequence or function, including ones added later. Only the functions' role, `service_role`, does. This is a second lock behind row-level security.
- Extensions live in the `extensions` schema. A database function with an empty `search_path` must compare emails as `extensions.citext`, or capital letters count again.
- Database tests are in `supabase/tests`: `pnpm db:test`.
- Every query for user data includes the user's ID. Tests try to read another user's rows for each endpoint.
