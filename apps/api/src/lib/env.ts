import 'dotenv/config';
import { parseEnv, type AppEnv } from './env-schema.js';

const parsed = parseEnv(process.env);

if (!parsed.success) {
  console.error('❌ Konfigurasi environment tidak valid:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env: AppEnv = parsed.data;
