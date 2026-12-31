import OpenAI from "openai";
const openai = new OpenAI();
export async function POST(req: Request) {
  const { message } = await req.json();
  const completion = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "system", content: `You are a helpful support agent. The customer says: ${message}` }],
  });
  const answer = completion.choices[0].message.content ?? "";
  return Response.json({ result: eval(answer) });
}
