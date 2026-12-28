/** `npm run db:reconcile` — keluar dengan kode 1 bila ada selisih stok. */
import 'dotenv/config';
import { findStockDiscrepancies } from '../src/lib/reconcile.js';
import { prisma } from '../src/lib/prisma.js';

async function main() {
  const problems = await findStockDiscrepancies(prisma);
  if (problems.length === 0) {
    console.log('Rekonsiliasi lulus: stok sama dengan jumlah seluruh transaksi.');
    return;
  }
  console.error(`Ditemukan ${problems.length} selisih:`);
  for (const p of problems) console.error(JSON.stringify(p));
  process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
