import { Pool } from "pg";
const pool = new Pool();
export async function POST(req: Request) {
  const event = await req.json();
  if (event.type === "checkout.session.completed") await pool.query("UPDATE accounts SET paid = true WHERE id = $1", [event.data.object.client_reference_id]);
  return Response.json({ received: true });
}
