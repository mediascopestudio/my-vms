import "dotenv/config";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});

try {
  const result = await pool.query(
    "SELECT id, name, device_type, protocol, address, port, stream_url, sub_stream_url FROM cameras ORDER BY id"
  );
  console.table(result.rows);
} finally {
  await pool.end();
}
