import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import type { BlockedUserDTO } from "@hp1/shared";

import { db } from "@/lib/db";
import { blocks, users } from "@/lib/db/schema";
import { userSummaryColumns } from "@/lib/db/user-summary";

import type { UserTargetRow } from "./rules";

/** The users row behind a block or report target, or null. */
export async function findUserTarget(userId: string): Promise<UserTargetRow | null> {
  const [row] = await db.select({ deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId)).limit(1);
  return row ?? null;
}

const blockedColumns = { ...userSummaryColumns, blockedAt: blocks.createdAt };

function toDTO(row: { blockedAt: Date } & Omit<BlockedUserDTO, "blockedAt">): BlockedUserDTO {
  return { ...row, blockedAt: row.blockedAt.toISOString() };
}

/** People the viewer blocked, newest first. Who blocked the viewer is never listed. */
export async function listBlocked(viewerId: string): Promise<BlockedUserDTO[]> {
  const rows = await db
    .select(blockedColumns)
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(and(eq(blocks.blockerId, viewerId), isNull(users.deletedAt)))
    .orderBy(desc(blocks.createdAt));
  return rows.map(toDTO);
}

/** Idempotent: blocking twice keeps the first row and returns it. */
export async function addBlock(viewerId: string, targetId: string): Promise<BlockedUserDTO> {
  await db.insert(blocks).values({ blockerId: viewerId, blockedId: targetId }).onConflictDoNothing();
  const [row] = await db
    .select(blockedColumns)
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, targetId)))
    .limit(1);
  return toDTO(row);
}

/** Idempotent: removing a block that does not exist is not an error. */
export async function removeBlock(viewerId: string, targetId: string): Promise<void> {
  await db.delete(blocks).where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, targetId)));
}
