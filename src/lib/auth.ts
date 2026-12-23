import { connectToDatabase } from '@/lib/db';
import bcrypt from 'bcryptjs';

const COLLECTION = 'admin_credentials';
const KEY = 'admin_password';
const SALT_ROUNDS = 12;

/** bcrypt hashes start with $2a$ / $2b$ / $2y$. */
function isHash(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('$2');
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/**
 * Verify the admin credential supplied in the Authorization header.
 *
 * - Never fails open: any DB/connection error denies access.
 * - No hardcoded password. If no credential is stored yet, falls back to the
 *   ADMIN_PASSWORD env var (and seeds a hashed credential on first use).
 * - Passwords are stored hashed (bcrypt). A legacy plaintext credential still
 *   works once and is transparently upgraded to a hash — no manual reset needed.
 */
export async function isAuthorized(authHeader: string | null): Promise<boolean> {
  if (!authHeader) return false;

  let db;
  try {
    ({ db } = await connectToDatabase());
  } catch {
    return false; // fail closed — never allow access when the DB is unreachable
  }

  const creds = await db.collection(COLLECTION).findOne({ key: KEY });

  // No stored credential yet → fall back to the env var (no hardcoded secret).
  if (!creds || typeof creds.password !== 'string') {
    const envPass = process.env.ADMIN_PASSWORD;
    if (!envPass || authHeader !== envPass) return false;
    try {
      await db.collection(COLLECTION).updateOne(
        { key: KEY },
        { $set: { key: KEY, password: await hashPassword(envPass) } },
        { upsert: true }
      );
    } catch {
      /* best-effort seeding; auth still succeeds */
    }
    return true;
  }

  const stored = creds.password as string;

  if (isHash(stored)) {
    return bcrypt.compare(authHeader, stored);
  }

  // Legacy plaintext credential: verify directly, then upgrade to a hash.
  if (authHeader === stored) {
    try {
      await db
        .collection(COLLECTION)
        .updateOne({ key: KEY }, { $set: { password: await hashPassword(stored) } });
    } catch {
      /* best-effort upgrade; auth still succeeds */
    }
    return true;
  }

  return false;
}
