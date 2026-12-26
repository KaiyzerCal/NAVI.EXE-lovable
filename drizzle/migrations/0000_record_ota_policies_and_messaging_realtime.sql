-- Record changes already applied to the live database (idempotent).
DROP POLICY IF EXISTS "CI can write ota bundles" ON storage.objects;
DROP POLICY IF EXISTS "CI can update ota bundles" ON storage.objects;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'navi_message_threads'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.navi_message_threads;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'navi_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.navi_messages;
  END IF;
END
$$;