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
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "Unauthorized" }, 401);

    const { plan_id, utr } = await request.json();
    const normalizedUtr = typeof utr === "string" ? utr.trim().toUpperCase() : "";
    if (
      typeof plan_id !== "string" ||
      !/^[A-Z0-9]{6,30}$/i.test(normalizedUtr)
    ) {
      return json({ error: "Enter a valid UTR / transaction reference." }, 400);
    }

    const { data: plan, error: planError } = await supabase
      .from("subscription_plans")
      .select("id,name,price_paise,currency,is_active")
      .eq("id", plan_id)
      .eq("is_active", true)
      .maybeSingle();

    if (planError) throw planError;
    if (!plan) return json({ error: "This subscription plan is not available." }, 400);

    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .insert({
        user_id: userData.user.id,
        plan_id: plan.id,
        provider: "fampay",
        amount_paise: plan.price_paise,
        currency: plan.currency,
        status: "manual_review",
        utr: normalizedUtr,
        metadata: {
          submitted_by: userData.user.id,
          submitted_email: userData.user.email,
          review_required: true,
        },
      })
      .select("id,status,created_at")
      .single();

    if (paymentError) {
      if (paymentError.code === "23505") {
        return json({ error: "This UTR has already been submitted." }, 409);
      }
      throw paymentError;
    }

    await supabase.from("audit_logs").insert({
      actor_user_id: userData.user.id,
      target_user_id: userData.user.id,
      action: "payment_submitted",
      entity_type: "payment",
      entity_id: payment.id,
      details: { provider: "fampay", plan_id: plan.id, utr: normalizedUtr },
    });

    return json({
      payment_id: payment.id,
      status: payment.status,
      message: "Payment submitted for admin verification.",
    }, 201);
  } catch (error) {
    console.error("submit-fampay-payment", error);
    return json({ error: "Payment submission failed." }, 500);
  }
});
