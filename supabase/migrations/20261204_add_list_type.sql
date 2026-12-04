-- Adds list types (shopping / travel / notes) to items and history.
-- Additive and backwards compatible: every existing row becomes 'shopping'.
alter table public.items   add column if not exists list_type text not null default 'shopping';
alter table public.history add column if not exists list_type text not null default 'shopping';

alter table public.items   drop constraint if exists items_list_type_check;
alter table public.items   add  constraint items_list_type_check   check (list_type in ('shopping', 'travel', 'notes'));
alter table public.history drop constraint if exists history_list_type_check;
alter table public.history add  constraint history_list_type_check check (list_type in ('shopping', 'travel', 'notes'));

create index if not exists items_family_list_type_idx   on public.items   (family_id, list_type);
create index if not exists history_family_list_type_idx on public.history (family_id, list_type);
