import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
export default function Orders() {
  const [orders, setOrders] = useState<any[]>([]);
  useEffect(() => {
    supabase.from("orders").select("*").then(({ data }) => setOrders(data ?? []));
  }, []);
  return <ul>{orders.map((o) => <li key={o.id}>{o.total}</li>)}</ul>;
}
