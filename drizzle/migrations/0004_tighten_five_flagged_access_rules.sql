-- Tighten five access rules flagged by the security scan. Apply through Lovable.

-- You see follows you're part of, not everyone's.
drop policy if exists follows_read on public.operator_follows;
create policy follows_read on public.operator_follows for select to authenticated
  using (auth.uid() = follower_id or auth.uid() = following_id);

-- Only the server writes chat diagnostics, and it bypasses these rules.
drop policy if exists "anyone may write diagnostics" on public.navi_chat_diagnostics;

-- The app doesn't show other people's posts or reactions from these tables.
drop policy if exists "Anyone authenticated can read posts" on public.social_posts;
create policy "Read own posts" on public.social_posts for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Anyone authenticated can read reactions" on public.post_reactions;
create policy "Read own reactions" on public.post_reactions for select to authenticated using (auth.uid() = user_id);

-- Phone updates download by public address; nobody needs to list the folder.
drop policy if exists "Anyone can read ota bundles" on storage.objects;
