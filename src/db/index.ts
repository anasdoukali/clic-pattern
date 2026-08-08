import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __clicPatternPostgresqlPool?: Pool;
};

export const pool =
  databaseUrl
    ? globalForDb.__clicPatternPostgresqlPool ??
      new Pool({
        connectionString: databaseUrl,
      })
    : undefined;

if (pool && process.env.NODE_ENV !== "production") {
  globalForDb.__clicPatternPostgresqlPool = pool;
}

function missingDatabaseUrl(): never {
  throw new Error("DATABASE_URL is required");
}

export const db = pool
  ? drizzle(pool)
  : new Proxy(
      {},
      {
        get: missingDatabaseUrl,
      },
    ) as ReturnType<typeof drizzle>;
