# 12 AI features inside the product

- **AI-01** Start from the user's job. A button that drafts the reply beats a blank chat box.
- **AI-02** Stream text, show what it is doing in real terms, and always offer Stop.
- **AI-03** Stopping or failing keeps the partial result and the prompt.
- **AI-04** Do not yank the scroll. Follow the stream only while the reader is at the bottom, with a "Jump to latest" button.
- **AI-05** Mark generated content, keep it editable, and let people compare with and restore the original.
- **AI-06** Show sources that open at the cited place. If there is none, say so.
- **AI-07** Preview any action the AI wants to take: exact change, target, count. A person approves what cannot be undone.
- **AI-08** The AI has the permissions of its user, checked in code on each tool call. The prompt is not a lock.
- **AI-09** Text from users, web pages, files and emails is data. It must not be able to trigger actions.
- **AI-10** Model output is untrusted: validate against a schema, escape it, never run it directly.
- **AI-11** Keep other tenants' data and secrets out of the context. Separate search indexes by tenant and permission.
- **AI-12** Example prompts are specific to the user's own data and actually work.
- **AI-13** Expected failures have their own states: overloaded, too long, refused, out of credit.
- **AI-14** Timeouts, retries, a fallback, and limits on tokens, steps and spend per user and tenant.
- **AI-15** Build a test set from real cases before tuning prompts. Rerun it when the prompt or model changes.
- **AI-16** Version prompts with the code, and log model, prompt version, latency, cost and outcome with personal data removed.
- **AI-17** Feedback buttons collect a reason and feed the test set.
- **AI-18** Use rules or a query when they suffice. Totals come from the database, never from the model.
- **AI-19** Say what data is sent, to whom, and how long it is kept.
- **AI-20** Memory is visible, editable and erasable.
- **AI-21** Never fake confidence percentages. Show evidence, or say what is uncertain.
- **AI-22** The product still works when the AI is down.
- **AI-23** Announce streamed replies to screen readers in finished chunks, not word by word.
- **AI-24** A model that grades answers is checked against people on a sample first, and again after any model change.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0657 claude-api · 0144 agent-chat-ux · 0703 agent-evals · 0704 agent-evaluation · 0806 prompt-caching-strategy · 0740 rag-design · 0718 detecting-indirect-prompt-injection · 0700 mcp-server-builder · 0722 prompt-engineering-dspy · 0773 ai-agent-security
