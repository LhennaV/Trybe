-- Search (EXP-02, decided 2026-12-08): trigram matching with pg_trgm.
-- Matches parts of words and small typos in any language, through GIN
-- indexes. Used by src/server/search/search.ts with ILIKE '%text%' and the
-- word similarity operator <%. Supabase keeps extensions in the
-- "extensions" schema, so the operator class is named in full.

create extension if not exists pg_trgm with schema extensions;--> statement-breakpoint

create index if not exists idx_posts_title_trgm on public.posts using gin (title extensions.gin_trgm_ops);--> statement-breakpoint
create index if not exists idx_posts_caption_trgm on public.posts using gin (caption extensions.gin_trgm_ops);--> statement-breakpoint
create index if not exists idx_items_name_trgm on public.items using gin (name extensions.gin_trgm_ops);--> statement-breakpoint
create index if not exists idx_users_handle_trgm on public.users using gin (handle extensions.gin_trgm_ops);--> statement-breakpoint
create index if not exists idx_users_display_name_trgm on public.users using gin (display_name extensions.gin_trgm_ops);
