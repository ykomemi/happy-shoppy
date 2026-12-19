-- Public bucket for the Home cards' photo thumbnails. Anyone can read (they're the same 8 pictures
-- for everyone); only the server (service role) can write: no insert/update policies on purpose.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbs', 'thumbs', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;
