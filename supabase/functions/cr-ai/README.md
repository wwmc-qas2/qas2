# cr-ai — AI writing help for CR – Clarification Requests

Optional. Without it the CR module works fully; only the ✨ AI buttons show a "not installed" message.

## Install (once, about 5 minutes)
1. Supabase Dashboard → project **fbuvnbehzqheqhfqzocy** → **Edge Functions** → **Deploy a new function** → *Via editor*.
2. Name it exactly `cr-ai`, paste `index.ts`, press **Deploy**.
3. Edge Functions → **Secrets** → add `ANTHROPIC_API_KEY` = your key from console.anthropic.com (paid per use).
   Optional: `CR_AI_MODEL` (default `claude-sonnet-5-5`), `CR_AI_DAILY_LIMIT` (default 300 calls/day),
   `CR_AI_ORIGINS` (default `https://wwmc-qas2.github.io`).
4. In CORE: CR → Settings → **Test the AI service**.

## Safety
- The key is stored only as a Supabase secret, never in the website.
- Calls are accepted only from the CORE site address and are capped per day.
- Until the planned Supabase Auth upgrade ("Phase 0"), the function cannot tell CORE users apart, so
  someone who copies the public anon key could still call it up to the daily cap. Keep the cap low.
- The prompt forbids inventing technical facts; the user must review every change before it is kept.
