import './_env';
import { eq } from 'drizzle-orm';
import { db } from '../src/lib/db';
import { user } from '../src/lib/db/schema';

// Usage: pnpm admin:promote <email>
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Cách dùng: pnpm admin:promote <email>');
    process.exit(1);
  }
  const updated = await db
    .update(user)
    .set({ role: 'admin' })
    .where(eq(user.email, email))
    .returning({ id: user.id, email: user.email });
  if (updated.length === 0) {
    console.error(`Không tìm thấy người dùng với email ${email}. Hãy đăng ký trước.`);
    process.exit(1);
  }
  console.log(`Đã cấp quyền admin cho ${updated[0].email}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
