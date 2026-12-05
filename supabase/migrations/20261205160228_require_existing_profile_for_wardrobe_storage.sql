-- Additive defense in depth: a deleted user can retain an unexpired JWT.
-- Existing permissive ownership policies still apply. This restrictive
-- policy additionally requires a live profile for the wardrobe bucket.
create policy "Wardrobe storage requires a live account profile"
on storage.objects
as restrictive
for all
to authenticated
using (
  bucket_id <> 'wardrobe-photos'
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
  )
)
with check (
  bucket_id <> 'wardrobe-photos'
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
  )
);
