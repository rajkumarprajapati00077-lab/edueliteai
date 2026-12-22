import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const ADMIN_EMAIL = "rajkumar.prajapati00077@gmail.com";

async function findUserByEmail(
  supabase: ReturnType<typeof createClient>,
  email: string,
) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw error;
    const found = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === email,
    );
    if (found) return found;
    if (data.users.length < 1000) return null;
  }
  return null;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const auth = request.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const token = auth.slice(7);
    const { data: actorData, error: actorError } = await supabase.auth.getUser(token);
    if (
      actorError ||
      !actorData.user ||
      actorData.user.email?.toLowerCase() !== ADMIN_EMAIL
    ) {
      return json({ error: "Admin access required" }, 403);
    }

    const { email, action, plan_id, expires_at } = await request.json();
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return json({ error: "Enter a valid Gmail address." }, 400);
    }
    if (!["grant", "revoke"].includes(action)) {
      return json({ error: "Invalid subscription action." }, 400);
    }

    const target = await findUserByEmail(supabase, normalizedEmail);
    if (!target) return json({ error: "No user was found for this email." }, 404);

    if (action === "revoke") {
      const { error } = await supabase
        .from("subscriptions")
        .update({ status: "cancelled" })
        .eq("user_id", target.id);
      if (error) throw error;
    } else {
      if (typeof plan_id !== "string") {
        return json({ error: "Select a subscription plan." }, 400);
      }
      const { data: plan, error: planError } = await supabase
        .from("subscription_plans")
        .select("id,name,duration_days,is_active")
        .eq("id", plan_id)
        .eq("is_active", true)
        .maybeSingle();
      if (planError) throw planError;
      if (!plan) return json({ error: "This subscription plan is not available." }, 400);

      let expiresAt: string | null = null;
      if (expires_at) {
        const parsed = new Date(expires_at);
        if (Number.isNaN(parsed.getTime())) {
          return json({ error: "Enter a valid expiry date." }, 400);
        }
        expiresAt = parsed.toISOString();
      } else if (plan.duration_days) {
        expiresAt = new Date(
          Date.now() + plan.duration_days * 24 * 60 * 60 * 1000,
        ).toISOString();
      }

      const { error } = await supabase
        .from("subscriptions")
        .upsert({
          user_id: target.id,
          plan_id: plan.id,
          plan: plan.name,
          status: "active",
          expires_at: expiresAt,
        }, { onConflict: "user_id" });
      if (error) throw error;
    }

    await supabase.from("audit_logs").insert({
      actor_user_id: actorData.user.id,
      target_user_id: target.id,
      action: action === "grant" ? "subscription_granted" : "subscription_revoked",
      entity_type: "subscription",
      entity_id: target.id,
      details: { email: normalizedEmail, plan_id: plan_id ?? null, expires_at: expires_at ?? null },
    });

    return json({
      success: true,
      message: action === "grant"
        ? "Pro membership granted successfully."
        : "Pro membership revoked successfully.",
      user_id: target.id,
    });
  } catch (error) {
    console.error("admin-manage-subscription", error);
    return json({ error: "Subscription update failed." }, 500);
  }
});
