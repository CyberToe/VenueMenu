create table venue_photos (
  id text primary key,
  venue_id text not null references venues (id),
  image bytea not null,
  mime text not null,
  caption text not null default '',
  created_at timestamptz not null default now()
);

create index venue_photos_venue_idx on venue_photos (venue_id, created_at);
