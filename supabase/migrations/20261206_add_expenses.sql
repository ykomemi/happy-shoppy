-- Expenses list type: amount, currency, date, tag (category), type, note.
-- Additive: existing rows keep NULL in the new columns.
alter table public.items
  add column if not exists amount       numeric(12,2),
  add column if not exists currency     text,
  add column if not exists spent_at     timestamptz,
  add column if not exists category     text,
  add column if not exists expense_type text,
  add column if not exists note         text;

alter table public.items   drop constraint if exists items_list_type_check;
alter table public.items   add  constraint items_list_type_check   check (list_type in ('shopping', 'travel', 'notes', 'expenses'));
alter table public.history drop constraint if exists history_list_type_check;
alter table public.history add  constraint history_list_type_check check (list_type in ('shopping', 'travel', 'notes', 'expenses'));

alter table public.items drop constraint if exists items_currency_check;
alter table public.items add  constraint items_currency_check check (currency is null or currency in ('EUR', 'USD'));
alter table public.items drop constraint if exists items_expense_type_check;
alter table public.items add  constraint items_expense_type_check check (expense_type is null or expense_type in ('online', 'instore'));

create index if not exists items_family_expenses_idx on public.items (family_id, list_type, spent_at desc);
