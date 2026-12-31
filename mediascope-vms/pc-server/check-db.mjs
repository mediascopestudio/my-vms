import "dotenv/config";
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL
});

try {
  await client.connect();
  const result = await client.query(
    "SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY tablename",
    ["public"]
  );
  console.log("EXISTING DATABASE TABLES:");
  console.table(result.rows);
} catch (error) {
  console.log("ERROR:", error.message);
} finally {
  await client.end().catch(() => {});
}
