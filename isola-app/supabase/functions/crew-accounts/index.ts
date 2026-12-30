// Supabase Edge Function: crew-accounts (v4.4, 9/24/26; v108, 12/30/26)
// Lets the owner (and only the owner) create, rename, reset and turn off crew logins from the
// Crew & time screen. Crew logins are name-only: "tony" → tony@crew.isola-ri.com, a login
// name that never receives mail. Each is tagged app_metadata.role = "crew", which is what
// sends it to the crew app and keeps it out of everything else.
// v108: "update" changes the login name, the password or both, then ends that person's old sign-ins.
// A password is only ever passed on to be set. It is never read back, returned, stored or logged here.
import { createClient } from "npm:@supabase/supabase-js@2";

const DOMAIN = "crew.isola-ri.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const cleanName = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // who is asking — must be the owner
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who?.user) return json({ error: "Sign in first" }, 401);
  const { data: me } = await admin.from("app_users").select("role,active").eq("user_id", who.user.id).maybeSingle();
  if (me?.role !== "owner" || me?.active === false) return json({ error: "Only the owner can manage logins" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const action = String(body.action ?? "");

  if (action === "create") {
    const username = cleanName(body.username);
    const password = String(body.password ?? "");
    const worker_id = String(body.worker_id ?? "");
    if (username.length < 2) return json({ error: "Pick a login name (letters and numbers)" }, 400);
    if (password.length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
    const { data: w } = await admin.from("workers").select("id,name").eq("id", worker_id).maybeSingle();
    if (!w) return json({ error: "Crew member not found" }, 400);
    const { data: taken } = await admin.from("app_users").select("user_id").eq("username", username).maybeSingle();
    if (taken) return json({ error: `"${username}" is already used` }, 400);

    const { data: made, error } = await admin.auth.admin.createUser({
      email: `${username}@${DOMAIN}`, password, email_confirm: true,
      app_metadata: { role: "crew" }, user_metadata: { name: w.name },
    });
    if (error || !made.user) return json({ error: error?.message ?? "Could not create login" }, 400);
    const { error: e2 } = await admin.from("app_users").insert({ user_id: made.user.id, role: "crew", worker_id: w.id, username });
    if (e2) { await admin.auth.admin.deleteUser(made.user.id); return json({ error: e2.message }, 400); }
    return json({ ok: true, username });
  }

  // the rest act on an existing crew login — never on the owner
  const user_id = String(body.user_id ?? "");
  const { data: target } = await admin.from("app_users").select("role,username").eq("user_id", user_id).maybeSingle();
  if (!target || target.role !== "crew") return json({ error: "Crew login not found" }, 400);

  // "reset" is the old name for a password-only update; older copies of the app still send it
  if (action === "update" || action === "reset") {
    const username = body.username == null || action === "reset" ? target.username : cleanName(body.username);
    const password = body.password ? String(body.password) : "";
    const renamed = username !== target.username;
    if (!renamed && !password) return json({ error: "Nothing to change" }, 400);
    if (username.length < 2) return json({ error: "Pick a login name (letters and numbers)" }, 400);
    if (password && password.length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
    if (action === "reset" && !password) return json({ error: "Password needs at least 8 characters" }, 400);
    if (renamed) {
      // take the name first: it is unique in app_users, so two people can't end up with the same one
      const { error } = await admin.from("app_users").update({ username }).eq("user_id", user_id);
      if (error) return json({ error: error.code === "23505" ? `"${username}" is already used` : error.message }, 400);
    }
    const { error } = await admin.auth.admin.updateUserById(user_id, {
      ...(renamed ? { email: `${username}@${DOMAIN}`, email_confirm: true } : {}),
      ...(password ? { password } : {}),
    });
    if (error) {
      if (renamed) await admin.from("app_users").update({ username: target.username }).eq("user_id", user_id);
      return json({ error: error.message }, 400);
    }
    // sign out every phone that used the old login. If this fails the change itself still stands, so say so.
    const { error: e3 } = await admin.rpc("end_crew_sessions", { p_user: user_id });
    return json({ ok: true, username, signed_out: !e3 });
  }
  if (action === "off") {
    // active=false cuts off the crew data right away; the ~100-year ban stops them signing in again
    await admin.from("app_users").update({ active: false }).eq("user_id", user_id);
    const { error } = await admin.auth.admin.updateUserById(user_id, { ban_duration: "876000h" });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }
  if (action === "on") {
    await admin.from("app_users").update({ active: true }).eq("user_id", user_id);
    const { error } = await admin.auth.admin.updateUserById(user_id, { ban_duration: "none" });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }
  if (action === "status") {
    const { data } = await admin.auth.admin.getUserById(user_id);
    const banned = !!(data?.user as any)?.banned_until && new Date((data!.user as any).banned_until) > new Date();
    return json({ ok: true, banned, last_sign_in_at: data?.user?.last_sign_in_at ?? null });
  }
  return json({ error: "Unknown action" }, 400);
});
