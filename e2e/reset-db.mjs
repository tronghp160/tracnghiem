// Starts every e2e run from an empty database (runs before the Next.js server starts).
import fs from 'node:fs';
import path from 'node:path';

fs.rmSync(path.join(process.cwd(), '.data', 'pglite-e2e'), { recursive: true, force: true });
