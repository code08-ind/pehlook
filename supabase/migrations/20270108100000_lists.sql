-- Lists, things people own, and history (FR-06, FR-07).

ALTER TABLE list_items ADD COLUMN added_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE owned_items ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
DROP INDEX owned_items_user_idx;
CREATE INDEX owned_items_user_idx ON owned_items (user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX scans_variant_idx ON scans (user_id, variant_id, scanned_at DESC) WHERE status = 'confirmed';

CREATE FUNCTION public.create_list(p_user uuid, p_key uuid, p_list jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid := public.claim_key(p_user, p_key, 'POST /lists', p_list, v_id);
BEGIN
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  IF (SELECT count(*) FROM public.lists WHERE user_id = p_user) >= 100 THEN
    RAISE EXCEPTION 'too many lists' USING ERRCODE = 'PH002';
  END IF;
  INSERT INTO public.lists (id, user_id, name, kind, budget_paise) VALUES (v_id, p_user,
    p_list ->> 'name', p_list ->> 'kind', (p_list ->> 'budgetPaise')::bigint);
  RETURN v_id;
END
$$;

/* Adds an item or changes what is named. A new one gets the offer it was last scanned from. */
CREATE FUNCTION public.put_list_item(p_user uuid, p_list uuid, p_variant uuid, p_item jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_old public.list_items;
  v_offer uuid := (p_item ->> 'offerId')::uuid;
  v_preview uuid := (p_item ->> 'previewId')::uuid;
  v_state text;
BEGIN
  PERFORM FROM public.lists WHERE id = p_list AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the list is not there' USING ERRCODE = 'PH004';
  END IF;
  PERFORM FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
    WHERE v.id = p_variant AND (p.visibility = 'public'
      OR (p.visibility = 'private' AND p.created_by_user_id = p_user));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the item is not there' USING ERRCODE = 'PH004';
  END IF;
  IF v_offer IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.offers WHERE id = v_offer AND variant_id = p_variant AND archived_at IS NULL)
    OR v_preview IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.previews WHERE id = v_preview AND user_id = p_user AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'the offer or preview is not there' USING ERRCODE = 'PH004';
  END IF;

  SELECT * INTO v_old FROM public.list_items WHERE list_id = p_list AND variant_id = p_variant;
  IF v_old.id IS NULL THEN
    IF (SELECT count(*) FROM public.list_items WHERE list_id = p_list) >= 100 THEN
      RAISE EXCEPTION 'the list is full' USING ERRCODE = 'PH002';
    END IF;
    INSERT INTO public.list_items (list_id, variant_id, offer_id) VALUES (p_list, p_variant,
      (SELECT offer_id FROM public.scans WHERE user_id = p_user AND variant_id = p_variant
        AND status = 'confirmed' ORDER BY scanned_at DESC LIMIT 1))
      RETURNING * INTO v_old;
  END IF;
  v_state := coalesce(p_item ->> 'state', v_old.state);
  UPDATE public.list_items SET
    offer_id = CASE WHEN p_item ? 'offerId' THEN v_offer ELSE offer_id END,
    preview_id = CASE WHEN p_item ? 'previewId' THEN v_preview ELSE preview_id END,
    section = CASE WHEN p_item ? 'section' THEN p_item ->> 'section' ELSE section END,
    state = v_state,
    bought_at = CASE WHEN v_state = 'bought' THEN coalesce(bought_at, now()) END
  WHERE id = v_old.id;
END
$$;

/* Items with the price that counts: the shop's price now, or else the one the person saw. */
CREATE FUNCTION public.priced_items(p_user uuid, p_lists uuid[])
RETURNS TABLE (list_id uuid, variant_id uuid, offer_id uuid, preview_id uuid, section text, state text,
  bought_at timestamptz, added_at timestamptz, price_paise bigint, price_from text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT i.list_id, i.variant_id, i.offer_id, i.preview_id, i.section, i.state, i.bought_at, i.added_at,
    coalesce(o.price_paise, s.price_seen_paise),
    CASE WHEN o.price_paise IS NOT NULL THEN 'offer' WHEN s.price_seen_paise IS NOT NULL THEN 'scan' END
  FROM public.lists l
  JOIN public.list_items i ON i.list_id = l.id
  LEFT JOIN LATERAL (
    SELECT x.price_paise FROM public.offers x LEFT JOIN public.shops h ON h.id = x.shop_id
    WHERE x.id = i.offer_id AND x.archived_at IS NULL AND (x.shop_id IS NULL OR h.status = 'verified')) o ON true
  LEFT JOIN LATERAL (
    SELECT c.price_seen_paise FROM public.scans c
    WHERE c.user_id = p_user AND c.variant_id = i.variant_id AND c.status = 'confirmed'
      AND c.price_seen_paise IS NOT NULL ORDER BY c.scanned_at DESC LIMIT 1) s ON true
  WHERE l.user_id = p_user AND l.id = ANY (p_lists)
  ORDER BY i.added_at, i.id
$$;

/* Count and total of each list. What was rejected is not counted, what was bought is. */
CREATE FUNCTION public.list_totals(p_user uuid, p_lists uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(list_id, total), '{}') FROM (
    SELECT list_id, jsonb_build_object('items', count(*),
      'totalPaise', coalesce(sum(price_paise) FILTER (WHERE state <> 'rejected'), 0),
      'withoutPrice', count(*) FILTER (WHERE state <> 'rejected' AND price_paise IS NULL)) AS total
    FROM public.priced_items(p_user, p_lists) GROUP BY list_id) t
$$;

/* Honest No: reasons to think again about what is still being considered. Each names its evidence. */
CREATE FUNCTION public.list_doubts(p_user uuid, p_list uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH considered AS (
    SELECT i.variant_id, i.added_at, p.name, p.product_group FROM public.lists l
    JOIN public.list_items i ON i.list_id = l.id AND i.state = 'considering'
    JOIN public.product_variants v ON v.id = i.variant_id JOIN public.products p ON p.id = v.product_id
    WHERE l.id = p_list AND l.user_id = p_user
  ), owned AS (
    SELECT DISTINCT ON (c.variant_id) c.added_at, jsonb_build_object('code', 'ALREADY_OWNED',
      'variantId', c.variant_id, 'ownedItem', jsonb_build_object('id', o.id, 'name', o.name)) AS doubt
    FROM considered c JOIN public.owned_items o ON o.user_id = p_user AND o.deleted_at IS NULL
      AND (o.variant_id = c.variant_id OR (o.product_group = c.product_group
        AND extensions.similarity(o.name, c.name) >= 0.45))
    ORDER BY c.variant_id, (o.variant_id = c.variant_id) DESC NULLS LAST, extensions.similarity(o.name, c.name) DESC
  ), newest AS (
    -- A later check of the same kind and place replaces an earlier one.
    SELECT DISTINCT ON (k.variant_id, k.kind, k.space_id, k.owned_item_id) c.added_at, k.*
    FROM considered c JOIN public.checks k ON k.user_id = p_user AND k.variant_id = c.variant_id
    ORDER BY k.variant_id, k.kind, k.space_id, k.owned_item_id, k.created_at DESC
  )
  SELECT coalesce(jsonb_agg(doubt ORDER BY added_at, doubt ->> 'code'), '[]') FROM (
    SELECT added_at, doubt FROM owned
    UNION ALL
    SELECT added_at, jsonb_build_object('code', 'DOES_NOT_FIT', 'variantId', variant_id,
      'checkId', id, 'checkKind', kind, 'marginMm', margin_mm)
    FROM newest WHERE verdict = 'no') d
$$;

/* Saves a new thing that somebody owns, or changes what is named in it. Returns its ID. */
CREATE FUNCTION public.save_owned_item(p_user uuid, p_key uuid, p_id uuid, p_item jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_saved uuid;
  v_new public.owned_items;
BEGIN
  IF p_id IS NULL THEN
    v_saved := public.claim_key(p_user, p_key, 'POST /owned-items', p_item, v_id);
    IF v_saved IS NOT NULL THEN
      RETURN v_saved;
    END IF;
    v_new.id := v_id;
    v_new.user_id := p_user;
    v_new.facts := '{}';
    v_new.created_at := now();
  ELSE
    SELECT * INTO v_new FROM public.owned_items
      WHERE id = p_id AND user_id = p_user AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
    END IF;
  END IF;

  IF p_item ? 'name' THEN v_new.name := p_item ->> 'name'; END IF;
  IF p_item ? 'group' THEN v_new.product_group := (p_item ->> 'group')::public.product_group; END IF;
  IF p_item ? 'purchasedOn' THEN v_new.purchased_on := (p_item ->> 'purchasedOn')::date; END IF;
  IF p_item ? 'warrantyEndsOn' THEN v_new.warranty_ends_on := (p_item ->> 'warrantyEndsOn')::date; END IF;
  IF p_item ? 'variantId' THEN
    v_new.variant_id := (p_item ->> 'variantId')::uuid;
    IF v_new.variant_id IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
      WHERE v.id = v_new.variant_id AND (p.visibility = 'public'
        OR (p.visibility = 'private' AND p.created_by_user_id = p_user))) THEN
      RAISE EXCEPTION 'the product is not there' USING ERRCODE = 'PH004';
    END IF;
  END IF;
  IF p_item ? 'photoMediaId' THEN v_new.photo_media_id := (p_item ->> 'photoMediaId')::uuid; END IF;
  IF p_item ? 'billMediaId' THEN v_new.bill_media_id := (p_item ->> 'billMediaId')::uuid; END IF;
  IF EXISTS (
    SELECT FROM (VALUES ('photoMediaId', v_new.photo_media_id, 'product'), ('billMediaId', v_new.bill_media_id, 'document'))
      AS w(field, media, kind)
    WHERE p_item ? w.field AND w.media IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.media_assets m WHERE m.id = w.media AND m.owner_user_id = p_user
        AND m.kind = w.kind AND m.status = 'ready')) THEN
    RAISE EXCEPTION 'the photo is not there' USING ERRCODE = 'PH004';
  END IF;
  IF p_item ? 'facts' THEN
    SELECT v_new.facts - coalesce(array_agg(f ->> 'key'), '{}')
      || coalesce(jsonb_object_agg(f ->> 'key', jsonb_build_object('value', f -> 'value', 'unit', f -> 'unit',
        'source', f -> 'source', 'trust', public.trust_of(f ->> 'source')))
        FILTER (WHERE jsonb_typeof(f -> 'value') <> 'null'), '{}')
      INTO v_new.facts FROM jsonb_array_elements(p_item -> 'facts') f;
  END IF;
  IF v_new.warranty_ends_on < v_new.purchased_on THEN
    RAISE EXCEPTION 'the warranty ends before it began' USING ERRCODE = 'PH006';
  END IF;

  INSERT INTO public.owned_items SELECT v_new.* ON CONFLICT (id) DO UPDATE SET
    variant_id = excluded.variant_id, product_group = excluded.product_group, name = excluded.name,
    facts = excluded.facts, photo_media_id = excluded.photo_media_id, bill_media_id = excluded.bill_media_id,
    purchased_on = excluded.purchased_on, warranty_ends_on = excluded.warranty_ends_on;
  RETURN v_id;
END
$$;
