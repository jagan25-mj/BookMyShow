-- Movies: a show is an event in a cinema hall, linked to the film it screens.

alter table stadiums drop constraint stadiums_sport_check;
alter table stadiums add constraint stadiums_sport_check
  check (sport in ('football', 'cricket', 'basketball', 'f1', 'cinema'));

create table movies (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,120}$'),
  title         text not null,
  tagline       text,
  synopsis      text,
  certificate   text not null default 'UA' check (certificate in ('U', 'UA', 'UA13+', 'UA16+', 'A')),
  runtime_min   int not null check (runtime_min between 30 and 300),
  genres        text[] not null default '{}',
  languages     text[] not null default '{}',
  formats       text[] not null default '{2D}',
  release_date  date not null,
  rating_x10    smallint check (rating_x10 between 0 and 100),   -- audience score, 8.4 = 84
  poster_hue    smallint not null default 260,                    -- generated poster art, no images
  is_featured   boolean not null default false,
  created_at    timestamptz not null default now()
);

alter table events add column movie_id uuid references movies(id);
alter table events add column format text;                 -- '2D', '3D', 'IMAX 3D' for shows
create index on events (movie_id, starts_at);
