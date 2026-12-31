import "dotenv/config";
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL
});

try {
  await client.connect();
  const result = await client.query(
    "SELECT id, username, display_name, role, enabled FROM users ORDER BY username"
  );
  console.log("REGISTERED USERS:");
  console.table(result.rows);
  console.log("Total users:", result.rowCount);
} catch (error) {
  console.log("ERROR:", error.message);
} finally {
  await client.end().catch(() => {});
}
