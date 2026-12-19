create table artists (
  id text primary key,
  name text not null,
  name_key text not null,
  bio text not null default '',
  claimed_by text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index artists_name_key_idx on artists (name_key);

create table venues (
  id text primary key,
  name text not null,
  name_key text not null,
  address text not null,
  lat double precision,
  lng double precision,
  geocode_label text,
  claimed_by text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index venues_name_key_idx on venues (name_key);

create table shows (
  id text primary key,
  artist_id text not null references artists (id),
  venue_id text not null references venues (id),
  show_date date not null,
  start_time text,
  created_by text,
  created_at timestamptz not null default now()
);

create index shows_date_idx on shows (show_date);
create index shows_artist_idx on shows (artist_id);
create index shows_venue_idx on shows (venue_id);

create table samples (
  id text primary key,
  artist_id text not null references artists (id),
  title text not null,
  kind text not null,
  mime text,
  audio bytea,
  source_url text,
  created_at timestamptz not null default now()
);

create index samples_artist_idx on samples (artist_id);

create table listen_links (
  id text primary key,
  artist_id text not null references artists (id),
  platform text not null,
  url text not null,
  created_at timestamptz not null default now()
);

create index listen_links_artist_idx on listen_links (artist_id);
