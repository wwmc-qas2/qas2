// Supabase Edge Function "cr-ai" — writing help for CR – Clarification Requests (QAS2 CORE).
// The Anthropic API key stays here as a secret; the website never sees it.
// Bundle with ../_shared/core.ts in a disposable project only.
// Secrets: ANTHROPIC_API_KEY (required) · CR_AI_MODEL (required)
//          CR_AI_ORIGINS (optional, comma list, default https://offline.invalid) · CR_AI_DAILY_LIMIT (optional, default 300)
const MODEL = Deno.env.get("CR_AI_MODEL") || "";
const ORIGINS = (Deno.env.get("CR_AI_ORIGINS") || "https://offline.invalid").split(",").map((s) => s.trim());
const LIMIT = +(Deno.env.get("CR_AI_DAILY_LIMIT") || 300);
let day = "", used = 0;

const RULES = `You help an O&M engineer at a combined-cycle power plant in Saudi Arabia write a formal "O&M Clarification Request" (CR) to the EPC contractor.
STRICT RULES — follow every one:
1. Use ONLY facts present in the user's text and the context given. Never invent or "complete" technical facts, KKS numbers, tag numbers, equipment names or ratings, operating limits, set points, dates, quantities, contractual clauses, standards, document or drawing numbers, revisions or vendor names.
2. Where a needed fact is missing, write [to be confirmed] instead of guessing.
3. Keep every number, unit, KKS code and document number exactly as written.
4. Formal technical British English, objective tone, no marketing words, no exaggeration of risk.
5. Plain text only. Blank line between paragraphs. "- " for bullets, "1. " for numbered steps. No markdown headings unless asked.`;

const ACT: Record<string, string> = {
  "Improve Writing": "Improve clarity, flow and structure. Keep the meaning and every fact.",
  "Make More Technical": "Use precise engineering terminology where the facts allow. Do not add facts.",
  "Make More Professional": "Make the tone formal and suitable for a contractual clarification to the EPC.",
  "Shorten": "Make it shorter and tighter. Keep every fact, number and reference.",
  "Expand": "Explain more fully by clarifying the reasoning already present. Do NOT add new facts; mark gaps with [to be confirmed].",
  "Correct Grammar": "Correct grammar, spelling and punctuation only. Change nothing else.",
};
const SECTIONS = ["free", "bg", "exist", "obs", "concern", "opi", "mi", "ri", "si", "just", "req", "rec"];

function cors(origin: string | null) {
  const ok = origin && ORIGINS.includes(origin);
  return { "Access-Control-Allow-Origin": ok ? origin! : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
const json = (o: unknown, status: number, h: Record<string, string>) => new Response(JSON.stringify(o), { status, headers: { ...h, "Content-Type": "application/json" } });

import { coreMember } from "../_shared/core.ts";
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = cors(origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return json({ error: "POST only" }, 405, h);
  if (!origin || !ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403, h);
  if (!await coreMember(req)) return json({ error: "Sign in required" }, 401, h);
  if (!MODEL) return json({ error: "AI model not configured" }, 503, h);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "ANTHROPIC_API_KEY secret is not set for the cr-ai function" }, 500, h);
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; }
  if (++used > LIMIT) return json({ error: "Daily AI limit reached — try again tomorrow" }, 429, h);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400, h); }
  if (!b || typeof b.text !== "string") return json({error:"Bad request"},400,h);
  const action = String(b.action || ""), text = String(b.text || "").slice(0, 30000);
  const ctx = JSON.stringify(b.context || {}).slice(0, 8000);
  if (!text.trim()) return json({ error: "No text" }, 400, h);
  let user: string, draft = false;
  if (action === "Generate CR Draft") {
    draft = true;
    user = `Context (form fields typed by the engineer):\n${ctx}\n\nEngineer's notes:\n"""\n${text}\n"""\n\nArrange ONLY these facts into CR sections. Reply with JSON only, no prose, in this shape:\n{"sections":{"bg":"Background","exist":"Existing Condition","obs":"Technical Observation","concern":"Identified Concern","opi":"Operational Impact","mi":"Maintenance Impact","ri":"Reliability Impact","si":"Safety Impact","just":"Technical Justification","req":"Requested Clarification","rec":"Recommended Action"},"notes":"short list of facts that are missing and marked [to be confirmed]"}\nReplace each value with the section text. Leave a section as "" when the notes say nothing about it. The Requested Clarification must be written as clear questions to the EPC.`;
  } else if (Object.hasOwn(ACT,action)) {
    user = `Context:\n${ctx}\n\nTask: ${ACT[action]}\n\nText:\n"""\n${text}\n"""\n\nReply with the revised text only.`;
  } else return json({ error: "Unknown action" }, 400, h);
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(45000),
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4000, temperature: 0.2, system: RULES, messages: [{ role: "user", content: user }] }),
  }).catch(() => null);
  if (!r) return json({error:"Provider unavailable"},502,h);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "AI provider error" }, 502, h);
  const out = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
  if (!out) return json({error:"Empty reply"},502,h);
  if (!draft) return json({ text: out }, 200, h);
  try {
    const m = out.match(/\{[\s\S]*\}/);
    const p = JSON.parse(m ? m[0] : out);
    const s: Record<string, string> = {};
    SECTIONS.forEach((k) => { if (typeof p.sections?.[k] === "string") s[k] = p.sections[k]; });
    if (!Object.keys(s).length) return json({error:"Empty draft"},502,h);
    return json({ sections: s, notes: String(p.notes || "") }, 200, h);
  } catch { return json({ error: "The AI reply could not be read — try again" }, 502, h); }
});
