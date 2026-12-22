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

    const { payment_id, action, note } = await request.json();
    if (typeof payment_id !== "string" || !["approve", "reject"].includes(action)) {
      return json({ error: "Invalid payment verification request." }, 400);
    }

    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .select("id,user_id,plan_id,status,provider")
      .eq("id", payment_id)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment) return json({ error: "Payment record not found." }, 404);
    if (payment.provider !== "fampay") {
      return json({ error: "Only FamPay manual payments can be verified here." }, 400);
    }

    if (action === "reject") {
      const { error } = await supabase
        .from("payments")
        .update({
          status: "failed",
          failure_reason: typeof note === "string" ? note.trim() : "Rejected by admin",
        })
        .eq("id", payment.id);
      if (error) throw error;
    } else {
      const { data: plan, error: planError } = await supabase
        .from("subscription_plans")
        .select("id,name,duration_days,is_active")
        .eq("id", payment.plan_id)
        .eq("is_active", true)
        .maybeSingle();
      if (planError) throw planError;
      if (!plan) return json({ error: "The selected plan is no longer available." }, 400);

      const expiresAt = plan.duration_days
        ? new Date(Date.now() + plan.duration_days * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const { error: subscriptionError } = await supabase
        .from("subscriptions")
        .upsert({
          user_id: payment.user_id,
          plan_id: plan.id,
          plan: plan.name,
          status: "active",
          expires_at: expiresAt,
        }, { onConflict: "user_id" });
      if (subscriptionError) throw subscriptionError;

      const { error: paymentUpdateError } = await supabase
        .from("payments")
        .update({
          status: "paid",
          paid_at: new Date().toISOString(),
          metadata: { verified_by: actorData.user.id, note: note ?? null },
        })
        .eq("id", payment.id);
      if (paymentUpdateError) throw paymentUpdateError;
    }

    await supabase.from("audit_logs").insert({
      actor_user_id: actorData.user.id,
      target_user_id: payment.user_id,
      action: action === "approve" ? "payment_approved" : "payment_rejected",
      entity_type: "payment",
      entity_id: payment.id,
      details: { note: note ?? null },
    });

    return json({
      success: true,
      message: action === "approve"
        ? "Payment approved and Pro membership activated."
        : "Payment rejected.",
    });
  } catch (error) {
    console.error("admin-verify-payment", error);
    return json({ error: "Payment verification failed." }, 500);
  }
});
