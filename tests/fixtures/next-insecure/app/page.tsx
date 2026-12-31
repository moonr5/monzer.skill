"use client";
import { useState } from "react";
export default function Home() {
  const [items, setItems] = useState([]);
  async function load() {
    const res = await fetch("/api/tickets/search?q=a");
    setItems(await res.json());
  }
  async function close(id: string) { await fetch(`/api/tickets/${id}`, { method: "PATCH" }); }
  async function report() { await fetch("/api/reports"); }
  return <main><button onClick={load}>Load tickets</button><button onClick={() => close("1")}>Close ticket</button><button onClick={report}>Download report</button></main>;
}
