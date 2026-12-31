import { Pool } from "pg";
export async function GET(req: Request) {
  const pool = new Pool();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  const { rows } = await pool.query(`SELECT * FROM tickets WHERE title ILIKE '%${q}%'`);
  return Response.json(rows);
}
