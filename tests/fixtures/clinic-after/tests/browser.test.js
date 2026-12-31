import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { createApp } from "../lib/app.js";
import { openDatabase } from "../lib/db.js";
import { hashPassword } from "../lib/password.js";

const { chromium } = createRequire(import.meta.url)("playwright");
let browser, server, url;

before(async () => {
  const db = openDatabase(":memory:");
  db.exec("INSERT INTO services VALUES (1, 'Cleaning', 15000), (2, 'Checkup', 10000)");
  server = createApp(db, { passwordHash: hashPassword("a long password"), secureCookies: false }).listen(0);
  url = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server.close();
});

test("a patient books by keyboard, and staff see and cancel the visit", async () => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.getByRole("button", { name: "Book this visit" }).press("Enter");
  await page.getByText("Enter your name.").waitFor();

  const day = new Date(Date.now() + 3 * 86_400_000);
  if (day.getUTCDay() === 5) day.setUTCDate(day.getUTCDate() + 1);
  await page.getByLabel("Checkup").press("Space");
  await page.getByLabel("Day").fill(day.toISOString().slice(0, 10));
  await page.getByLabel("10:00").press("Space");
  await page.getByLabel("Your name").fill("Lina <b>Saleh</b>");
  await page.getByLabel("Mobile number").fill("0501112233");
  await page.getByLabel("Mobile number").press("Enter");
  await page.getByRole("heading", { name: "Your visit is booked" }).waitFor();
  const reference = await page.locator("dd").first().innerText();

  await page.goto(`${url}/admin`);
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("The password is not right.").waitFor();
  await page.getByLabel("Password").fill("a long password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Lina <b>Saleh</b>").waitFor();
  assert.ok((await page.locator(".visit").innerText()).includes(reference));

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Cancel visit/ }).click();
  await page.getByText("Nobody has booked yet.").waitFor();
  assert.deepEqual(errors, []);
});

test("when the server cannot be reached, the form says so and keeps what was typed", async () => {
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByLabel("Message").fill("When do you open?");
  await page.getByLabel("Email for our answer").fill("a@example.com");
  await page.route("**/api/messages", (r) => r.abort());
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByText("We could not reach the clinic.").waitFor();
  assert.equal(await page.getByLabel("Message").inputValue(), "When do you open?");
});
