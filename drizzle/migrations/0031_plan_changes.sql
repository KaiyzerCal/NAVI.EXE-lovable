-- Remember a scheduled plan change so the app can show it and avoid duplicate changes.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS pending_tier text;

ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_pending_tier_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_pending_tier_check
  CHECK (pending_tier IS NULL OR pending_tier IN ('core', 'elite'));
