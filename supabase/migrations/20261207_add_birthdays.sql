-- Birthdays list type: day and month required by the app, year optional.
-- (The free-text note reuses the existing items.note column.)
alter table public.items
  add column if not exists bday_day smallint check (bday_day between 1 and 31),
  add column if not exists bday_month smallint check (bday_month between 1 and 12),
  add column if not exists bday_year smallint check (bday_year between 1900 and 2100);

alter table public.items   drop constraint if exists items_list_type_check;
alter table public.items   add  constraint items_list_type_check   check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays'));
alter table public.history drop constraint if exists history_list_type_check;
alter table public.history add  constraint history_list_type_check check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays'));
