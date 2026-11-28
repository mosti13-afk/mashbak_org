-- 0014: the posts and events of a closed group are for its members only (Mostafa, 13 Nov 2026: "posts and events of
-- a closed group also be hidden from non-members"). Until now only the group itself was hidden (0012).
--
-- A post belongs to a group through the group's tag (src/lib/groups.ts groupTag), an event through events.program_id.
-- Everything is enforced here, in the database: the member pages, the public site, the sitemap, the recommendations
-- and Mashbakni all read through these policies. The weekly email reads with the service role and filters in
-- src/server/notify/bulk.ts.

-- 1. The tag a group's posts carry: the same rule as groupTag (the first part of the Arabic name, else English, else
--    the slug; at most 40 characters).
create or replace function public.group_tag(title jsonb, slug text) returns text
language sql immutable as $$
  select left(btrim(split_part(coalesce(nullif(title ->> 'ar', ''), nullif(title ->> 'en', ''), slug), '|', 1), E' \t\n\r'), 40);
$$;

-- 2. The tags (lower case, as the tag filter compares) of the closed groups the viewer is not a member of.
create or replace function public.closed_tags() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(lower(public.group_tag(g.title, g.slug))), '{}'::text[])
    from programs g
   where g.is_group and g.group_closed
     and not exists (select 1 from group_members gm where gm.program_id = g.id and gm.member_id = auth.uid());
$$;
revoke all on function public.closed_tags() from public;
grant execute on function public.closed_tags() to mashbak_app;

-- 3. Is this program a closed group the viewer is not a member of?
create or replace function public.closed_to_me(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from programs p where p.id = g and p.is_group and p.group_closed)
     and not exists (select 1 from group_members gm where gm.program_id = g and gm.member_id = auth.uid());
$$;
revoke all on function public.closed_to_me(uuid) from public;
grant execute on function public.closed_to_me(uuid) to mashbak_app;

-- 4. Posts: a post with a closed group's tag is read by the group's members, its author and admins. A member cannot
--    put a closed group's tag on a post unless they are in the group. (Members cannot change tags afterwards: 0004
--    grants update on status and closed_at only.) Replies follow: the reply policies read the post through this one.
drop policy if exists "asks read" on public.asks;
create policy "asks read" on public.asks for select using (
  public.is_admin()
  or (public.is_active_member() and (
        member_id = auth.uid()
        or not exists (select 1 from unnest(tags) t where lower(t) = any ((select public.closed_tags())::text[])))));

drop policy if exists "asks insert" on public.asks;
create policy "asks insert" on public.asks for insert with check (
  member_id = auth.uid() and public.is_active_member()
  and not exists (select 1 from unnest(tags) t where lower(t) = any ((select public.closed_tags())::text[])));

-- 5. Events: an event linked to a closed group is read by the group's members and by admins; also by a member who
--    holds a registration for it (an admin can check a guest in) and by its door helpers. Signed-out visitors are in
--    no group, so such an event leaves the public site and the sitemap.
drop policy if exists "events read" on public.events;
create policy "events read" on public.events for select using (
  public.is_admin()
  or (status = 'published' and (
        program_id is null
        or not public.closed_to_me(program_id)
        or exists (select 1 from public.registrations r
                    where r.event_id = events.id and r.member_id = auth.uid() and r.status <> 'cancelled')
        or public.at_door(events.id))));
