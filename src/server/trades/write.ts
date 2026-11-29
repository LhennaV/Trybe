import "server-only";
import { eq, inArray, sql, type SQL } from "drizzle-orm";
import type { CancelTrade, CounterOffer, OfferTerms, ProposeTrade, SubmitRating } from "@/shared/contracts/trades";
import type { SessionUser } from "@/server/auth/session";
import { items, trades } from "@/server/db/schema";
import { withActor, type Tx } from "@/server/db/withActor";
import { assertCanContact } from "@/server/safety/blocks";
import { fileReport } from "@/server/safety/reports";
import { toTradeError } from "@/server/trades/dbErrors";

// Trade actions (TRD sections 8.6 and 11). Each one calls its database
// function (migration 0012), which locks the trade and checks every rule. The
// state machine (./stateMachine.ts) writes down the same rules, and the
// integration tests run the same matrix against both.

// A uuid[] parameter. Drizzle would otherwise spread a JS array into a list.
function uuidArray(ids: string[]): SQL {
  return sql`array[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::uuid[]`;
}

// A text[] parameter; an empty list still needs its type.
function textArray(values: string[]): SQL {
  if (values.length === 0) return sql`'{}'::text[]`;
  return sql`array[${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )}]::text[]`;
}

// The offer arguments every propose and counter call shares. Cash `from` stays
// "me" or "them"; the function stores it as initiator or recipient.
function offerArgs(terms: OfferTerms): SQL {
  return sql`${uuidArray(terms.giveItemIds)}, ${uuidArray(terms.wantItemIds)},
    ${terms.cash?.amount ?? null}::integer, ${terms.cash?.from ?? null}::text`;
}

async function run<T>(actorId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await withActor(actorId, fn);
  } catch (error) {
    throw toTradeError(error);
  }
}

// POST /api/trades (TRD-01, TRD-02, TRD-09). Returns the new trade's id.
export async function proposeTrade(user: SessionUser, input: ProposeTrade): Promise<string> {
  return run(user.id, async (tx) => {
    // SAFE-02: no trading across a block, either way. The owner of the wanted
    // items is the other person; the function checks the rest.
    const [owner] = await tx
      .select({ id: items.ownerId })
      .from(items)
      .where(inArray(items.id, input.wantItemIds))
      .limit(1);
    if (owner && owner.id !== user.id) await assertCanContact(tx, user.id, owner.id);
    const [row] = await tx.execute<{ id: string }>(sql`select app.trade_propose(${user.id}, ${offerArgs(input)}) as id`);
    return row.id;
  });
}

// POST /api/trades/:id/counter (TRD-03). Returns the new offer's id.
export async function counterTrade(user: SessionUser, tradeId: string, input: CounterOffer): Promise<string> {
  return run(user.id, async (tx) => {
    await assertCanContact(tx, user.id, await otherMember(tx, tradeId, user.id));
    const [row] = await tx.execute<{ id: string }>(
      sql`select app.trade_counter(${tradeId}, ${user.id}, ${offerArgs(input)}) as id`,
    );
    return row.id;
  });
}

// POST /api/trades/:id/accept (TRD-04, TRD-06)
export async function acceptTrade(user: SessionUser, tradeId: string): Promise<void> {
  await run(user.id, (tx) => tx.execute(sql`select app.trade_accept(${tradeId}, ${user.id})`));
}

// POST /api/trades/:id/decline (TRD-04)
export async function declineTrade(user: SessionUser, tradeId: string): Promise<void> {
  await run(user.id, (tx) => tx.execute(sql`select app.trade_decline(${tradeId}, ${user.id})`));
}

// POST /api/trades/:id/complete (MEET-05). Confirms my side of the handoff;
// the trade completes when both people have. Safe to repeat.
export async function completeTrade(user: SessionUser, tradeId: string): Promise<void> {
  await run(user.id, (tx) => tx.execute(sql`select app.trade_confirm_complete(${tradeId}, ${user.id})`));
}

// POST /api/trades/:id/ratings (RATE-01). Hidden from the other person until
// they rate too or 7 days pass (RATE-02).
export async function rateTrade(user: SessionUser, tradeId: string, input: SubmitRating): Promise<void> {
  await run(user.id, (tx) =>
    tx.execute(
      sql`select app.rating_submit(${tradeId}, ${user.id}, ${input.score}::integer,
        ${textArray(input.tags)}, ${input.note ?? null}::text)`,
    ),
  );
}

// POST /api/trades/:id/cancel (TRD-08, MEET-06). "They didn't show up"
// (no_show) also files a report on the trade, with the note, in the same
// transaction.
export async function cancelTrade(user: SessionUser, tradeId: string, input: CancelTrade): Promise<void> {
  await run(user.id, async (tx) => {
    await tx.execute(sql`select app.trade_cancel(${tradeId}, ${user.id}, ${input.reason})`);
    if (input.reason === "no_show") {
      await fileReport(tx, user.id, { targetType: "trade", targetId: tradeId, reason: "no_show", details: input.note });
    }
  });
}

// The other person in a trade when the user is in it. Otherwise null, and
// the database function gives the precise error.
async function otherMember(tx: Tx, tradeId: string, userId: string): Promise<string | null> {
  const [trade] = await tx.select().from(trades).where(eq(trades.id, tradeId)).limit(1);
  if (!trade) return null;
  if (trade.initiatorId === userId) return trade.recipientId;
  if (trade.recipientId === userId) return trade.initiatorId;
  return null;
}
