import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { MembershipStatus } from '../../../shared/access';
import { database } from '../../database/client';
import { members, timestamp } from '../../database/schema';
export type MemberRow = typeof members.$inferSelect;

export function findMembership(
  db: D1Database,
  household: string,
  issuer: string,
  subject: string,
) {
  return database(db)
    .select()
    .from(members)
    .where(
      and(
        eq(members.household_id, household),
        eq(members.issuer, issuer),
        eq(members.subject, subject),
      ),
    )
    .get();
}
export function initializeMembership(
  db: D1Database,
  id: string,
  household: string,
  issuer: string,
  subject: string,
  email: string,
  status: MembershipStatus,
  owner: boolean,
) {
  return database(db)
    .insert(members)
    .values({
      id,
      household_id: household,
      issuer,
      subject,
      email,
      status,
      decided_at: owner ? timestamp : null,
    })
    .onConflictDoUpdate({
      target: [members.household_id, members.issuer, members.subject],
      set: {
        email,
        status: owner ? 'approved' : sql`${members.status}`,
        decided_at: owner
          ? sql`CASE WHEN ${members.status} != 'approved' THEN ${timestamp} ELSE ${members.decided_at} END`
          : sql`${members.decided_at}`,
        version: sql`${members.version} + CASE WHEN ${members.email} != ${email} OR (${Number(owner)} = 1 AND ${members.status} != 'approved') THEN 1 ELSE 0 END`,
      },
    })
    .run();
}
export function listMembers(db: D1Database, household: string) {
  return database(db)
    .select()
    .from(members)
    .where(eq(members.household_id, household))
    .orderBy(desc(members.requested_at))
    .all();
}
export function updateMember(
  db: D1Database,
  status: Exclude<MembershipStatus, 'pending'>,
  id: string,
  household: string,
  version: number,
  ownerEmail: string,
) {
  return database(db)
    .update(members)
    .set({
      status,
      version: sql`${members.version} + 1`,
      decided_at: timestamp,
    })
    .where(
      and(
        eq(members.id, id),
        eq(members.household_id, household),
        eq(members.version, version),
        ne(sql`lower(${members.email})`, ownerEmail),
      ),
    )
    .returning()
    .get();
}
