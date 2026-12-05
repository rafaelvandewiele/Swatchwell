-- Private shortlist: candidate garments are never added to the wardrobe automatically.
create table public.user_shopping_shortlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 70),
  category text not null check (category in ('pants','shirt','tshirt','polo','sweater','jacket','shoes','accessory')),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  extra_colors text[] not null default '{}' check (
    cardinality(extra_colors) <= 5 and coalesce(array_ndims(extra_colors),1) = 1
    and array_position(extra_colors,null) is null
    and array_to_string(extra_colors,',') ~ '^(#[0-9a-f]{6}(,#[0-9a-f]{6}){0,4})?$'
  ),
  pattern text not null default 'solid' check (pattern in ('solid','striped','checked','dotted','herringbone','houndstooth','floral','paisley','printed','other')),
  brand text not null default '' check (char_length(brand) <= 50),
  price_cents integer check (price_cents between 0 and 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_shopping_shortlist_owner_updated_idx on public.user_shopping_shortlist(user_id,updated_at desc);
alter table public.user_shopping_shortlist enable row level security;
revoke all on public.user_shopping_shortlist from public,anon,authenticated;
grant select, delete on public.user_shopping_shortlist to authenticated;
grant insert (user_id,name,category,color,extra_colors,pattern,brand,price_cents) on public.user_shopping_shortlist to authenticated;
grant update (name,category,color,extra_colors,pattern,brand,price_cents,updated_at) on public.user_shopping_shortlist to authenticated;

create policy "Premium owners manage their shortlist" on public.user_shopping_shortlist
for all to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (p.is_premium or p.role='admin')))
with check (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (p.is_premium or p.role='admin')));
