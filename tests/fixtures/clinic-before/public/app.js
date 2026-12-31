const API = "http://localhost:3000";

async function loadServices() {
  const res = await fetch(API + "/api/services");
  const list = await res.json();
  document.getElementById("service").innerHTML = list.map((s) => `<option value="${s.price}">${s.name} - ${s.price} SAR</option>`).join("");
}

async function book() {
  const el = document.getElementById("service");
  await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: document.getElementById("name").value,
      phone: document.getElementById("phone").value,
      service: el.options[el.selectedIndex].text,
      price: el.value,
      day: document.getElementById("day").value,
      time: document.getElementById("time").value,
    }),
  });
  document.getElementById("msg").innerHTML = "Success! ✅";
}

function sendMessage() {
  // simulate sending the message
  setTimeout(() => {
    document.getElementById("cres").innerHTML = "Message sent successfully!";
    return true;
  }, 1000);
}

loadServices();
