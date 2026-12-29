// Only the caller's JWT reaches the identity RPC. Never use a service key here.
export async function coreMember(req: Request): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL");
  const apikey = Deno.env.get("SUPABASE_ANON_KEY");
  const Authorization = req.headers.get("authorization");
  if (!url || !apikey || !Authorization || !/^Bearer \S+$/i.test(Authorization)) return null;
  try {
    const res = await fetch(url + "/rest/v1/rpc/core_current_profile", {
      method: "POST", headers: { apikey, Authorization, "Content-Type": "application/json" },
      body: "{}", redirect: "error", signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]?.active || !rows[0].auth_user_id || !rows[0].id) return null;
    return String(rows[0].id);
  } catch { return null; }
}
