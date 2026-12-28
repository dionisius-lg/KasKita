-- ==============================================================================
-- Migration: Add household_settings table & sync support
-- Syncs shared target_budget and cutoff_day across family devices
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.household_settings (
  id TEXT PRIMARY KEY,
  target_budget NUMERIC(15,2) NOT NULL DEFAULT 10000000,
  cutoff_day INTEGER NOT NULL DEFAULT 25 CHECK (cutoff_day BETWEEN 1 AND 31),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_set_updated_at ON public.household_settings;
CREATE TRIGGER trg_set_updated_at
  BEFORE UPDATE ON public.household_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE public.household_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Family full access household_settings" ON public.household_settings;
CREATE POLICY "Family full access household_settings"
  ON public.household_settings FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- Update pull_changes to include household_settings
CREATE OR REPLACE FUNCTION public.pull_changes(last_pulled_at BIGINT)
RETURNS JSONB AS $$
DECLARE
  last_pulled_ts TIMESTAMPTZ;
  result JSONB;
BEGIN
  IF last_pulled_at IS NULL OR last_pulled_at = 0 THEN
    last_pulled_ts := to_timestamp(0);
  ELSE
    last_pulled_ts := to_timestamp(last_pulled_at / 1000.0);
  END IF;

  SELECT jsonb_build_object(
    'changes', jsonb_build_object(
      'users', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(u)) FROM public.users u WHERE u.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(u)) FROM public.users u WHERE u.updated_at > last_pulled_ts AND u.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      ),
      'wallets', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(w)) FROM public.wallets w WHERE w.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(w)) FROM public.wallets w WHERE w.updated_at > last_pulled_ts AND w.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      ),
      'categories', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(c)) FROM public.categories c WHERE c.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(c)) FROM public.categories c WHERE c.updated_at > last_pulled_ts AND c.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      ),
      'transactions', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(t)) FROM public.transactions t WHERE t.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(t)) FROM public.transactions t WHERE t.updated_at > last_pulled_ts AND t.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      ),
      'reminders', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(r)) FROM public.reminders r WHERE r.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(r)) FROM public.reminders r WHERE r.updated_at > last_pulled_ts AND r.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      ),
      'household_settings', jsonb_build_object(
        'created', COALESCE((SELECT jsonb_agg(row_to_json(hs)) FROM public.household_settings hs WHERE hs.created_at > last_pulled_ts), '[]'::jsonb),
        'updated', COALESCE((SELECT jsonb_agg(row_to_json(hs)) FROM public.household_settings hs WHERE hs.updated_at > last_pulled_ts AND hs.created_at <= last_pulled_ts), '[]'::jsonb),
        'deleted', '[]'::jsonb
      )
    ),
    'timestamp', (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT
  ) INTO result;

  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update push_changes to include household_settings
CREATE OR REPLACE FUNCTION public.push_changes(changes JSONB, last_pulled_at BIGINT)
RETURNS VOID AS $$
DECLARE
  rec JSONB;
  del_id TEXT;
BEGIN
  -- 1. Push Wallets
  IF changes->'wallets'->'created' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'wallets'->'created') LOOP
      INSERT INTO public.wallets (id, name, current_balance, is_active)
      VALUES (rec->>'id', rec->>'name', (rec->>'current_balance')::NUMERIC, COALESCE((rec->>'is_active')::BOOLEAN, TRUE))
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        current_balance = EXCLUDED.current_balance,
        is_active = EXCLUDED.is_active;
    END LOOP;
  END IF;

  IF changes->'wallets'->'updated' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'wallets'->'updated') LOOP
      UPDATE public.wallets SET
        name = COALESCE(rec->>'name', name),
        current_balance = COALESCE((rec->>'current_balance')::NUMERIC, current_balance),
        is_active = COALESCE((rec->>'is_active')::BOOLEAN, is_active)
      WHERE id = rec->>'id';
    END LOOP;
  END IF;

  -- 2. Push Categories
  IF changes->'categories'->'created' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'categories'->'created') LOOP
      INSERT INTO public.categories (id, name, group_name, type, is_active)
      VALUES (rec->>'id', rec->>'name', rec->>'group_name', rec->>'type', COALESCE((rec->>'is_active')::BOOLEAN, TRUE))
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        group_name = EXCLUDED.group_name,
        type = EXCLUDED.type,
        is_active = EXCLUDED.is_active;
    END LOOP;
  END IF;

  IF changes->'categories'->'updated' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'categories'->'updated') LOOP
      UPDATE public.categories SET
        name = COALESCE(rec->>'name', name),
        group_name = COALESCE(rec->>'group_name', group_name),
        type = COALESCE(rec->>'type', type),
        is_active = COALESCE((rec->>'is_active')::BOOLEAN, is_active)
      WHERE id = rec->>'id';
    END LOOP;
  END IF;

  -- 3. Push Transactions
  IF changes->'transactions'->'created' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'transactions'->'created') LOOP
      INSERT INTO public.transactions (id, user_id, wallet_id, category_id, amount, date, note, image_url)
      VALUES (
        rec->>'id',
        NULLIF(rec->>'user_id', '')::UUID,
        rec->>'wallet_id',
        rec->>'category_id',
        (rec->>'amount')::NUMERIC,
        (rec->>'date')::BIGINT,
        rec->>'note',
        rec->>'image_url'
      )
      ON CONFLICT (id) DO UPDATE SET
        amount = EXCLUDED.amount,
        date = EXCLUDED.date,
        note = EXCLUDED.note,
        image_url = EXCLUDED.image_url;
    END LOOP;
  END IF;

  IF changes->'transactions'->'updated' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'transactions'->'updated') LOOP
      UPDATE public.transactions SET
        wallet_id = COALESCE(rec->>'wallet_id', wallet_id),
        category_id = COALESCE(rec->>'category_id', category_id),
        amount = COALESCE((rec->>'amount')::NUMERIC, amount),
        date = COALESCE((rec->>'date')::BIGINT, date),
        note = COALESCE(rec->>'note', note),
        image_url = COALESCE(rec->>'image_url', image_url)
      WHERE id = rec->>'id';
    END LOOP;
  END IF;

  -- 4. Delete Transactions
  IF changes->'transactions'->'deleted' IS NOT NULL THEN
    FOR del_id IN SELECT jsonb_array_elements_text(changes->'transactions'->'deleted') LOOP
      DELETE FROM public.transactions WHERE id = del_id;
    END LOOP;
  END IF;

  -- 5. Push Reminders
  IF changes->'reminders'->'created' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'reminders'->'created') LOOP
      INSERT INTO public.reminders (id, title, amount, due_date, is_active, last_resolved_month)
      VALUES (
        rec->>'id',
        rec->>'title',
        NULLIF(rec->>'amount', '')::NUMERIC,
        (rec->>'due_date')::INTEGER,
        COALESCE((rec->>'is_active')::BOOLEAN, TRUE),
        rec->>'last_resolved_month'
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        amount = EXCLUDED.amount,
        due_date = EXCLUDED.due_date,
        is_active = EXCLUDED.is_active,
        last_resolved_month = EXCLUDED.last_resolved_month;
    END LOOP;
  END IF;

  IF changes->'reminders'->'updated' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'reminders'->'updated') LOOP
      UPDATE public.reminders SET
        title = COALESCE(rec->>'title', title),
        amount = COALESCE(NULLIF(rec->>'amount', '')::NUMERIC, amount),
        due_date = COALESCE((rec->>'due_date')::INTEGER, due_date),
        is_active = COALESCE((rec->>'is_active')::BOOLEAN, is_active),
        last_resolved_month = COALESCE(rec->>'last_resolved_month', last_resolved_month)
      WHERE id = rec->>'id';
    END LOOP;
  END IF;

  -- 6. Push Household Settings
  IF changes->'household_settings'->'created' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'household_settings'->'created') LOOP
      INSERT INTO public.household_settings (id, target_budget, cutoff_day)
      VALUES (
        rec->>'id',
        COALESCE((rec->>'target_budget')::NUMERIC, 10000000),
        COALESCE((rec->>'cutoff_day')::INTEGER, 25)
      )
      ON CONFLICT (id) DO UPDATE SET
        target_budget = EXCLUDED.target_budget,
        cutoff_day = EXCLUDED.cutoff_day;
    END LOOP;
  END IF;

  IF changes->'household_settings'->'updated' IS NOT NULL THEN
    FOR rec IN SELECT * FROM jsonb_array_elements(changes->'household_settings'->'updated') LOOP
      UPDATE public.household_settings SET
        target_budget = COALESCE((rec->>'target_budget')::NUMERIC, target_budget),
        cutoff_day = COALESCE((rec->>'cutoff_day')::INTEGER, cutoff_day)
      WHERE id = rec->>'id';
    END LOOP;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
