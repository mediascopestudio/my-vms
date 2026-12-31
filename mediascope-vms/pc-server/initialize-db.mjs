import "dotenv/config";
import fs from "node:fs/promises";
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL
});

try {
  await client.connect();
  const sql = await fs.readFile("./schema.sql", "utf8");
  await client.query(sql);
  console.log("MEDIASCOPE DATABASE INITIALIZED SUCCESSFULLY");
} catch (error) {
  console.log("DATABASE INITIALIZATION FAILED:", error.message);
} finally {
  await client.end().catch(() => {});
}
