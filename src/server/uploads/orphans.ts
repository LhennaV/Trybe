import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { createAdminClient } from "@/server/auth/supabase";
import { PHOTO_BUCKET } from "@/server/uploads/storage";

// Orphan photo cleanup (docs/database.md section 8). Runs daily from Vercel
// Cron (GET /api/cron/orphan-photos). Two kinds of leftovers, both only when
// older than 24 hours so a fresh upload has time to be attached:
//
// 1. Photo rows no item or post uses: uploaded and never posted, or left
//    behind when a post or item was deleted. The rows go first, then files.
// 2. Files in the bucket that no row points at (photos.path, thumb_path, or
//    users.photo_url): a failed request, or a file delete that didn't go
//    through. Found by reading storage.objects; deleted through the Storage
//    API, because deleting storage.objects rows doesn't remove the files.
//
// Batches of 100, safe to run twice. A file delete that fails is retried by
// the next run, since the file is still an orphan.

const BATCH = 100;
// Keeps one run well inside the function time limit; the rest waits a day.
const MAX_BATCHES = 20;
const MIN_AGE = sql`now() - interval '24 hours'`;

export type OrphanCleanupResult = { photoRows: number; files: number };

// Unused photo rows, deleted. Returns their file paths. Rows being attached
// right now are locked by claimPhotos(), so they are skipped, not taken.
async function deleteUnusedPhotoRows(): Promise<string[]> {
  const rows = await getDb().execute<{ path: string; thumb_path: string }>(sql`
    delete from public.photos
    where id in (
      select p.id from public.photos p
      where p.created_at < ${MIN_AGE}
        and not exists (select 1 from public.item_photos ip where ip.photo_id = p.id)
        and not exists (select 1 from public.post_photos pp where pp.photo_id = p.id)
      order by p.created_at
      limit ${BATCH}
      for update skip locked
    )
    returning path, thumb_path`);
  return rows.flatMap((r) => [r.path, r.thumb_path]);
}

// Files in the bucket that nothing points at.
async function findOrphanFiles(): Promise<string[]> {
  const rows = await getDb().execute<{ name: string }>(sql`
    select o.name from storage.objects o
    where o.bucket_id = ${PHOTO_BUCKET}
      and o.created_at < ${MIN_AGE}
      and o.name not like '%.emptyFolderPlaceholder'
      and not exists (select 1 from public.photos p where p.path = o.name or p.thumb_path = o.name)
      and not exists (
        select 1 from public.users u
        where u.photo_url like '%/storage/v1/object/public/' || ${PHOTO_BUCKET} || '/' || o.name
      )
    order by o.created_at
    limit ${BATCH}`);
  return rows.map((r) => r.name);
}

async function removeFiles(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await createAdminClient()
    .storage.from(PHOTO_BUCKET)
    .remove(paths);
  if (error) throw error;
}

export async function purgeOrphanPhotos(): Promise<OrphanCleanupResult> {
  const result: OrphanCleanupResult = { photoRows: 0, files: 0 };

  for (let round = 0; round < MAX_BATCHES; round++) {
    const paths = await deleteUnusedPhotoRows();
    if (paths.length === 0) break;
    result.photoRows += paths.length / 2;
    await removeFiles(paths);
    result.files += paths.length;
  }

  for (let round = 0; round < MAX_BATCHES; round++) {
    const names = await findOrphanFiles();
    if (names.length === 0) break;
    await removeFiles(names);
    result.files += names.length;
  }

  return result;
}
