import { createClient } from "npm:@supabase/supabase-js@2";

// resource-download: the only way Notes Hub files are served.
// The `resource-files` bucket is private; this function checks the catalog
// row's access_tier and returns a short-lived signed URL.
//   free tier -> no login required (Notes Hub is a public page,
//                "Free resources stay open")
//   pro tier  -> valid user JWT + active subscription, or the admin
// verify_jwt=false (like the other functions) because free resources must
// work without a user JWT; auth is enforced in code below.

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
const SIGNED_URL_TTL_SECONDS = 300;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    let payload: Record<string, unknown>;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Invalid request body." }, 400);
    }
    const resourceId = payload?.resource_id ?? payload?.id;
    if (typeof resourceId !== "string" || !UUID_RE.test(resourceId)) {
      return json({ error: "A valid resource_id is required." }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: resource, error: resourceError } = await supabase
      .from("resource_catalog")
      .select("id, access_tier, file_path, external_url, is_published")
      .eq("id", resourceId)
      .maybeSingle();
    if (resourceError) throw resourceError;
    if (!resource) return json({ error: "Resource not found." }, 404);

    // Resolve the caller only when needed (pro tier or unpublished row).
    // A missing/invalid token (including the anon/publishable key the
    // frontend sends when logged out) resolves to no user.
    const needsAuth = resource.access_tier === "pro" || !resource.is_published;
    let user: { id: string; email?: string } | null = null;
    if (needsAuth) {
      const auth = request.headers.get("Authorization") ?? "";
      if (auth.startsWith("Bearer ")) {
        const { data, error } = await supabase.auth.getUser(auth.slice(7));
        if (!error && data.user) user = data.user;
      }
    }
    const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL;

    if (!resource.is_published && !isAdmin) {
      return json({ error: "Resource not found." }, 404);
    }

    if (resource.access_tier === "pro" && !isAdmin) {
      if (!user) return json({ error: "Login is required for this resource." }, 401);
      const { data: subscriptions, error: subError } = await supabase
        .from("subscriptions")
        .select("status, expires_at")
        .eq("user_id", user.id);
      if (subError) throw subError;
      const now = Date.now();
      const active = (subscriptions ?? []).some(
        (subscription) =>
          subscription.status === "active" &&
          (!subscription.expires_at ||
            new Date(subscription.expires_at).getTime() > now),
      );
      if (!active) {
        return json(
          { error: "Full Platform Access is required for this resource." },
          403,
        );
      }
    }

    if (!resource.file_path) {
      if (resource.external_url) {
        return json({ url: resource.external_url, external: true });
      }
      return json({ error: "This resource is not available yet." }, 404);
    }

    const { data: signed, error: signError } = await supabase.storage
      .from("resource-files")
      .createSignedUrl(resource.file_path, SIGNED_URL_TTL_SECONDS);
    if (signError || !signed?.signedUrl) {
      console.error("resource-download sign", signError);
      return json({ error: "This resource is not available yet." }, 404);
    }

    return json({ url: signed.signedUrl, expires_in: SIGNED_URL_TTL_SECONDS });
  } catch (error) {
    console.error("resource-download", error);
    return json({ error: "Download failed. Please try again." }, 500);
  }
});
