-- Recipes: a new list type, and one flexible field for structured item details
-- (a recipe's ingredients, steps, times, servings, photo and source). Only adds; nothing existing changes.

alter table public.items   drop constraint if exists items_list_type_check;
alter table public.items   add  constraint items_list_type_check
  check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays', 'holidays', 'ideas', 'recipes'));
alter table public.history drop constraint if exists history_list_type_check;
alter table public.history add  constraint history_list_type_check
  check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays', 'holidays', 'ideas', 'recipes'));

-- details of an item, as JSON; capped at 64 KB so a row can't be used to store anything large
alter table public.items add column if not exists data jsonb;
alter table public.items drop constraint if exists items_data_size_check;
alter table public.items add constraint items_data_size_check
  check (data is null or (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 65536));
