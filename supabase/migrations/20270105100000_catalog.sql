-- Products, facts and scans (FR-01, FR-21).
-- Another code the functions know: PH004, something named in the request is not there, or not theirs.

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- What a photo scan read, for the person to check. Their choice is saved as a product, not here.
ALTER TABLE scans ADD COLUMN draft jsonb;

/* Barcodes are saved in one form, 14 digits, so each can be found however it was printed. Numbers
   that shops give out themselves are refused: two shops use the same one for different things. */
ALTER TABLE product_identifiers ADD CONSTRAINT product_identifiers_gtin_check
  CHECK (scheme <> 'gtin' OR (value ~ '^\d{14}$' AND value !~ '^(02|002|004|000000[02])'));
CREATE INDEX product_identifiers_model_idx
  ON product_identifiers (lower(value)) WHERE scheme = 'model_number';
CREATE INDEX products_name_idx ON products
  USING gin ((coalesce(brand, '') || ' ' || name) extensions.gin_trgm_ops) WHERE visibility = 'public';

/* Keeps a retry key for 24 hours with what it made. Returns NULL the first time, and after that what
   was made then. A second request at the same moment waits here for the first. */
CREATE FUNCTION public.claim_key(p_user uuid, p_key uuid, p_route text, p_request jsonb, p_id uuid)
RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_hash bytea := sha256(convert_to(p_request::text, 'UTF8'));
  v_saved public.idempotency_keys;
BEGIN
  DELETE FROM public.idempotency_keys
    WHERE user_id = p_user AND key = p_key AND expires_at <= now();
  INSERT INTO public.idempotency_keys
    (user_id, key, route, request_hash, response_status, response_body, expires_at)
    VALUES (p_user, p_key, p_route, v_hash, 201, jsonb_build_object('id', p_id), now() + interval '24 hours')
    ON CONFLICT (user_id, key) DO NOTHING;
  IF FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_saved FROM public.idempotency_keys WHERE user_id = p_user AND key = p_key;
  IF v_saved.route <> p_route OR v_saved.request_hash <> v_hash THEN
    RAISE EXCEPTION 'this key was used for another request' USING ERRCODE = 'PH003';
  END IF;
  RETURN (v_saved.response_body ->> 'id')::uuid;
END
$$;

/* As before, now with the shared function above. */
CREATE OR REPLACE FUNCTION public.start_upload(p_user uuid, p_key uuid, p_kind text, p_mime text, p_size bigint)
RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid := public.claim_key(p_user, p_key, 'POST /media',
    jsonb_build_object('kind', p_kind, 'mime', p_mime, 'size', p_size), v_id);
BEGIN
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  INSERT INTO public.media_assets (id, owner_user_id, kind, storage_key, mime_type, byte_size, expires_at)
    VALUES (v_id, p_user, p_kind, 'new/' || v_id, p_mime, p_size, now() + interval '24 hours');
  RETURN v_id;
END
$$;

/* A scan that is still being matched. */
CREATE FUNCTION public.start_scan(p_user uuid, p_key uuid, p_request jsonb, p_media uuid) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid := public.claim_key(p_user, p_key, 'POST /scans', p_request, v_id);
BEGIN
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  INSERT INTO public.scans (id, user_id, method, media_id)
    VALUES (v_id, p_user, p_request ->> 'method', p_media);
  RETURN v_id;
END
$$;

/* How far a source can be believed. Nobody sends the label: it follows from the source. */
CREATE FUNCTION public.trust_of(p_source text) RETURNS public.trust_label
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT (CASE WHEN p_source = 'user_tape' THEN 'measured'
    WHEN p_source IN ('maker', 'official_label', 'shop') THEN 'confirmed'
    ELSE 'estimated' END)::public.trust_label
$$;

/* Adds or corrects facts of a person's own product. The old value stays as history. A fact without a
   value is taken away. */
CREATE FUNCTION public.save_facts(p_user uuid, p_product uuid, p_facts jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  -- One at a time for each product, so a fact never has two current values.
  PERFORM FROM public.products
    WHERE id = p_product AND created_by_user_id = p_user AND visibility = 'private' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not their product' USING ERRCODE = 'PH004';
  END IF;
  UPDATE public.product_facts SET replaced_at = now()
    WHERE product_id = p_product AND variant_id IS NULL AND replaced_at IS NULL
      AND fact_key IN (SELECT f ->> 'key' FROM jsonb_array_elements(p_facts) f);
  INSERT INTO public.product_facts
    (product_id, fact_key, value_number, value_text, unit, source, trust)
  SELECT p_product, f ->> 'key',
    CASE WHEN jsonb_typeof(f -> 'value') = 'number' THEN (f ->> 'value')::numeric END,
    CASE WHEN jsonb_typeof(f -> 'value') = 'string' THEN f ->> 'value' END,
    f ->> 'unit', f ->> 'source', public.trust_of(f ->> 'source')
  FROM jsonb_array_elements(p_facts) f
  WHERE jsonb_typeof(f -> 'value') <> 'null';
  UPDATE public.products SET updated_at = now() WHERE id = p_product;
END
$$;

/* A person's own item, which only they can see. Returns its one variant. */
CREATE FUNCTION public.add_item(p_user uuid, p_product uuid, p_item jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_variant uuid;
  v_photos jsonb := coalesce(p_item -> 'photos', '[]');
BEGIN
  IF (SELECT count(*) FROM public.media_assets m
      JOIN jsonb_array_elements(v_photos) p ON m.id = (p ->> 'mediaId')::uuid
      WHERE m.owner_user_id = p_user AND m.kind = 'product' AND m.status = 'ready')
    <> jsonb_array_length(v_photos) THEN
    RAISE EXCEPTION 'a photo is not there' USING ERRCODE = 'PH004';
  END IF;
  INSERT INTO public.products (id, created_by_user_id, product_group, name, brand, description)
    VALUES (p_product, p_user, (p_item ->> 'group')::public.product_group, p_item ->> 'name',
      p_item ->> 'brand', p_item ->> 'description');
  INSERT INTO public.product_variants (product_id) VALUES (p_product) RETURNING id INTO v_variant;
  INSERT INTO public.product_media (product_id, media_id, view, position)
    SELECT p_product, (p ->> 'mediaId')::uuid, p ->> 'view', n - 1
    FROM jsonb_array_elements(v_photos) WITH ORDINALITY AS t(p, n);
  PERFORM public.save_facts(p_user, p_product, coalesce(p_item -> 'facts', '[]'));
  RETURN v_variant;
END
$$;

/* Any Item: saved by hand, and kept in the history like every other scan. */
CREATE FUNCTION public.save_item(p_user uuid, p_key uuid, p_item jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid := public.claim_key(p_user, p_key, 'POST /products', p_item, v_id);
BEGIN
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  INSERT INTO public.scans (user_id, method, status, variant_id, price_seen_paise)
    VALUES (p_user, 'manual', 'confirmed', public.add_item(p_user, v_id, p_item),
      (p_item ->> 'pricePaise')::bigint);
  RETURN v_id;
END
$$;

/* Ends a scan with a new item, when nothing found was the right one. */
CREATE FUNCTION public.confirm_scan_with_item(p_user uuid, p_scan uuid, p_item jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM FROM public.scans
    WHERE id = p_scan AND user_id = p_user AND status IN ('needs_choice', 'no_match') FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the scan has ended' USING ERRCODE = 'PH002';
  END IF;
  UPDATE public.scans SET status = 'confirmed', price_seen_paise = (p_item ->> 'pricePaise')::bigint,
    variant_id = public.add_item(p_user, gen_random_uuid(), p_item)
  WHERE id = p_scan;
END
$$;

/* Up to five public products that may be what a photo shows: the same brand and model number first,
   then names that look alike in the same group. Suggestions only. */
CREATE FUNCTION public.match_products(p_group public.product_group, p_brand text, p_model text, p_name text)
RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH found AS (
    SELECT p.id AS product_id, i.variant_id, 2::real AS near
    FROM public.product_identifiers i
    JOIN public.product_variants v ON v.id = i.variant_id
    JOIN public.products p ON p.id = v.product_id
    WHERE i.scheme = 'model_number' AND lower(i.value) = lower(p_model)
      AND lower(p.brand) = lower(p_brand) AND p.visibility = 'public'
    UNION ALL
    SELECT p.id, (SELECT v.id FROM public.product_variants v WHERE v.product_id = p.id ORDER BY v.label LIMIT 1),
      extensions.similarity(coalesce(p.brand, '') || ' ' || p.name, concat_ws(' ', p_brand, p_name))
    FROM public.products p
    WHERE p.visibility = 'public' AND p.product_group = p_group
      AND (coalesce(p.brand, '') || ' ' || p.name) OPERATOR(extensions.%) concat_ws(' ', p_brand, p_name)
  ), best AS (
    SELECT DISTINCT ON (product_id) variant_id, near FROM found
    WHERE variant_id IS NOT NULL ORDER BY product_id, near DESC
  )
  SELECT variant_id FROM best ORDER BY near DESC, variant_id LIMIT 5
$$;
