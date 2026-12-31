import { useState } from "react";
import { useNavigate } from "react-router-dom";
export default function Checkout() {
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const handlePayment = async () => {
    setIsLoading(true);
    // Simulate payment processing
    await new Promise((resolve) => setTimeout(resolve, 2000));
    setIsLoading(false);
    navigate("/orders");
  };
  return <button onClick={handlePayment}>{isLoading ? "Processing" : "Pay now"}</button>;
}
