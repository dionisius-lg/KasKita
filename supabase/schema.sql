-- ==============================================================================
-- KASKITA SUPABASE BACKEND SCHEMA & RPC
-- Offline-First Family Finance Tracker
-- ==============================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Create updated_at automated timestamp function
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==============================================================================
-- 3. TABLES DEFINITION
-- ==============================================================================

-- Users table (synced with Supabase Auth)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role_type TEXT NOT NULL DEFAULT 'user' CHECK (role_type IN ('admin', 'user')),
  permissions JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Wallets table (shared household accounts)
CREATE TABLE IF NOT EXISTS public.wallets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  current_balance NUMERIC(15,2) DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categories table (income and expense categories)
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_name TEXT,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Transactions table (shared household ledger)
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  wallet_id TEXT REFERENCES public.wallets(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES public.categories(id) ON DELETE CASCADE,
  amount NUMERIC(15,2) NOT NULL,
  date BIGINT NOT NULL, -- Epoch milliseconds timestamp (supports backdating)
  note TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Reminders table (recurring monthly bills)
CREATE TABLE IF NOT EXISTS public.reminders (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  amount NUMERIC(15,2),
  due_date INTEGER NOT NULL CHECK (due_date BETWEEN 1 AND 31),
  is_active BOOLEAN DEFAULT TRUE,
  last_resolved_month TEXT, -- Format YYYY-MM
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Household Settings table (shared monthly budget target & cycle cut-off day)
CREATE TABLE IF NOT EXISTS public.household_settings (
  id TEXT PRIMARY KEY,
  target_budget NUMERIC(15,2) NOT NULL DEFAULT 10000000,
  cutoff_day INTEGER NOT NULL DEFAULT 25 CHECK (cutoff_day BETWEEN 1 AND 31),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 4. ATTACH AUTOMATIC updated_at TRIGGERS
-- ==============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'wallets', 'categories', 'transactions', 'reminders', 'household_settings'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t);
  END LOOP;
END;
$$;

-- ==============================================================================
-- 5. RPC FUNCTIONS
-- ==============================================================================

-- RPC: get_user_count (Genesis Account Check)
-- Counts auth.users directly so fresh installs detect existing accounts even if public.users is empty.
-- Genesis rule: count = 0 shows initial Admin Register screen; count > 0 shows Login only.
CREATE OR REPLACE FUNCTION public.get_user_count()
RETURNS INTEGER AS $$
BEGIN
  RETURN (SELECT COUNT(*)::INTEGER FROM auth.users);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: mirror new Supabase Auth accounts into public.users automatically
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, role_type, permissions)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role_type', 'user'),
    CASE
      WHEN NULLIF(NEW.raw_user_meta_data->>'permissions', '') IS NOT NULL
        THEN (NEW.raw_user_meta_data->>'permissions')::JSONB
      ELSE '{}'::jsonb
    END
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    role_type = EXCLUDED.role_type,
    permissions = EXCLUDED.permissions;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- One-time backfill for existing accounts created before the trigger was added
INSERT INTO public.users (id, email, role_type, permissions)
SELECT
  id,
  email,
  COALESCE(raw_user_meta_data->>'role_type', 'user'),
  CASE
    WHEN NULLIF(raw_user_meta_data->>'permissions', '') IS NOT NULL
      THEN (raw_user_meta_data->>'permissions')::JSONB
    ELSE '{}'::jsonb
  END
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- RPC: pull_changes (WatermelonDB Sync Pull Protocol)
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

-- RPC: push_changes (WatermelonDB Sync Push Protocol)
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

-- ==============================================================================
-- 6. STORAGE BUCKET FOR RECEIPTS
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Storage Policy: Authenticated users can upload and read
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
CREATE POLICY "Allow authenticated uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'receipts');

DROP POLICY IF EXISTS "Allow public/authenticated read" ON storage.objects;
CREATE POLICY "Allow public/authenticated read"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "Allow authenticated delete" ON storage.objects;
CREATE POLICY "Allow authenticated delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'receipts');

-- ==============================================================================
-- 7. ROW LEVEL SECURITY (RLS) FOR SINGLE-TENANT HOUSEHOLD
-- ==============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_settings ENABLE ROW LEVEL SECURITY;

-- Allow full access for all authenticated family members
DROP POLICY IF EXISTS "Family full access users" ON public.users;
CREATE POLICY "Family full access users" ON public.users FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Family full access wallets" ON public.wallets;
CREATE POLICY "Family full access wallets" ON public.wallets FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Family full access categories" ON public.categories;
CREATE POLICY "Family full access categories" ON public.categories FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Family full access transactions" ON public.transactions;
CREATE POLICY "Family full access transactions" ON public.transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Family full access reminders" ON public.reminders;
CREATE POLICY "Family full access reminders" ON public.reminders FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Family full access household_settings" ON public.household_settings;
CREATE POLICY "Family full access household_settings" ON public.household_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Allow public read on get_user_count for genesis check
GRANT EXECUTE ON FUNCTION public.get_user_count() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pull_changes(BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.push_changes(JSONB, BIGINT) TO authenticated;
