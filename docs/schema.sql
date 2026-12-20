create table recalls (
  recall_number text primary key,
  product_description text,
  recalling_firm text,
  reason_for_recall text,
  classification text,
  distribution_pattern text,
  state text,
  report_date date,
  first_seen timestamptz default now()
);

create table watchlist (
  id bigint generated always as identity primary key,
  keyword text not null,
  created_at timestamptz default now()
);
