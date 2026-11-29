import "server-only";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { Page, PageQuery } from "@/shared/contracts/common";
import type { Item, MyItemsQuery } from "@/shared/contracts/items";
import { getDb } from "@/server/db";
import { categories, itemPhotos, items, photos } from "@/server/db/schema";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { toPhoto } from "@/server/photos/photos";
import { notBlockedBy } from "@/server/safety/blocks";

// Loads full items (category and photos) in the order of `ids`.
export async function loadItems(ids: string[]): Promise<Item[]> {
  if (ids.length === 0) return [];
  const db = getDb();

  const [rows, photoRows] = await Promise.all([
    db
      .select({ item: items, category: { id: categories.id, name: categories.name, hobbyId: categories.hobbyId } })
      .from(items)
      .innerJoin(categories, eq(categories.id, items.categoryId))
      .where(inArray(items.id, ids)),
    db
      .select({ itemId: itemPhotos.itemId, photo: photos })
      .from(itemPhotos)
      .innerJoin(photos, eq(photos.id, itemPhotos.photoId))
      .where(inArray(itemPhotos.itemId, ids))
      .orderBy(asc(itemPhotos.position)),
  ]);

  const byId = new Map(
    rows.map(({ item, category }) => [
      item.id,
      {
        id: item.id,
        ownerId: item.ownerId,
        name: item.name,
        category,
        condition: item.condition,
        photos: photoRows.filter((p) => p.itemId === item.id).map((p) => toPhoto(p.photo)),
        upForTrade: item.upForTrade,
        lookingFor: item.lookingFor,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      } satisfies Item,
    ]),
  );
  return ids.flatMap((id) => byId.get(id) ?? []);
}

// GET /api/me/items?status=&cursor=&limit=. Newest first.
export async function listMyItems(ownerId: string, query: MyItemsQuery): Promise<Page<Item>> {
  const filters: SQL[] = [eq(items.ownerId, ownerId)];
  if (query.status) filters.push(eq(items.status, query.status));
  return pageOfItems(filters, query);
}

// GET /api/users/:handle/items (PROF-03). The profile's gear tab: only what
// someone can actually get, so up for trade and available. Gear that isn't
// up for trade, or is reserved or traded, stays private to its owner.
// Empty for someone the viewer blocked (SAFE-02).
export async function listUserTradeItems(
  ownerId: string,
  query: PageQuery,
  viewerId: string | null = null,
): Promise<Page<Item>> {
  return pageOfItems(
    [
      eq(items.ownerId, ownerId),
      eq(items.upForTrade, true),
      eq(items.status, "available"),
      notBlockedBy(viewerId, items.ownerId),
    ],
    query,
  );
}

async function pageOfItems(filters: SQL[], query: PageQuery): Promise<Page<Item>> {
  const cursor = decodeCursor(query.cursor);
  const conditions: SQL[] = [...filters];
  if (cursor) conditions.push(sql`(${items.createdAt}, ${items.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`);

  // One extra row tells us whether there is a next page.
  const rows = await getDb()
    .select({ id: items.id, at: sql<string>`${items.createdAt}::text` })
    .from(items)
    .where(and(...conditions))
    .orderBy(desc(items.createdAt), desc(items.id))
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: await loadItems(page.map((r) => r.id)),
    nextCursor: rows.length > query.limit && last ? encodeCursor({ at: last.at, id: last.id }) : null,
  };
}
