import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { mockProducts } from "@/data/mockProducts";
import Hero from "@/components/Hero";
export default function Index() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    setInterval(() => setNow(new Date()), 1000);
  }, []);
  const visitors = Math.floor(Math.random() * 900);
  return (
    <main>
      <Hero />
      <p>{visitors} people are looking at this. {now.toLocaleTimeString()}</p>
      {mockProducts.map((p, i) => <div key={i} onClick={() => alert(p.name)}>{p.name}</div>)}
      <Link to="/wishlist">Wishlist</Link>
      <Link to="/checkout">Checkout</Link>
    </main>
  );
}
