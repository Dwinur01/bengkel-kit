import type { Prisma } from '@prisma/client';
import type { TransactionDetail, TransactionLineDto, TransactionListEntry } from '@bengkelkit/shared';
import { formatQuantity } from '../../lib/decimal.js';

export const transactionInclude = {
  createdBy: { select: { id: true, name: true } },
  actor: { select: { id: true, name: true } },
  project: { select: { name: true } },
  corrects: { select: { id: true, trxNo: true } },
  correctedBy: {
    orderBy: { id: 'asc' },
    select: { id: true, trxNo: true, reason: true, occurredAt: true },
  },
  lines: {
    orderBy: { id: 'asc' },
    include: {
      item: { select: { code: true, name: true, unit: { select: { name: true } } } },
      location: { select: { code: true, name: true } },
    },
  },
} satisfies Prisma.TransactionInclude;

export type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof transactionInclude }>;

function toLine(line: TransactionRow['lines'][number]): TransactionLineDto {
  return {
    id: line.id,
    itemId: line.itemId,
    itemCode: line.item.code,
    itemName: line.item.name,
    unit: line.item.unit.name,
    locationId: line.locationId,
    locationCode: line.location.code,
    locationName: line.location.name,
    delta: formatQuantity(line.delta),
    balanceAfter: formatQuantity(line.balanceAfter),
    note: line.note,
  };
}

export function toListEntry(row: TransactionRow): TransactionListEntry {
  return {
    id: row.id,
    trxNo: row.trxNo,
    type: row.type,
    occurredAt: row.occurredAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    actor: row.actor,
    purpose: row.purpose,
    projectName: row.project?.name ?? null,
    projectNote: row.projectNote,
    source: row.source,
    referenceNo: row.referenceNo,
    note: row.note,
    reason: row.reason,
    correctsId: row.correctsId,
    correctedByCount: row.correctedBy.length,
    lines: row.lines.map(toLine),
  };
}

export function toDetail(row: TransactionRow): TransactionDetail {
  return {
    ...toListEntry(row),
    corrects: row.corrects,
    correctedBy: row.correctedBy.map((c) => ({
      id: c.id,
      trxNo: c.trxNo,
      reason: c.reason,
      occurredAt: c.occurredAt.toISOString(),
    })),
  };
}
