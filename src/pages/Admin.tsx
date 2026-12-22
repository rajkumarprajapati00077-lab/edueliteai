import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AdminSidebar } from "@/components/AdminSidebar";
import { PageTransition } from "@/components/PageTransition";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type ProfileRow = Tables<"profiles">;
type SubscriptionRow = Tables<"subscriptions">;
type PlanRow = Tables<"subscription_plans">;
type PaymentRow = Tables<"payments">;
type ResourceRow = Tables<"resource_catalog">;
type AuditRow = Tables<"audit_logs">;

type PlanDraft = {
  name: string;
  price: string;
  duration: string;
  active: boolean;
};

type SettingsDraft = {
  supportEmail: string;
  fampayUpi: string;
  manualReview: boolean;
  maintenance: boolean;
};

const emptySettings: SettingsDraft = {
  supportEmail: "axoflyr@proton.me",
  fampayUpi: "9509565784@fam",
  manualReview: true,
  maintenance: false,
};

const formatCurrency = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
    .format(paise / 100);

const parseError = async (error: unknown, fallback: string) => {
  try {
    const body = await (error as { context?: Response }).context?.json();
    if (body?.error) return body.error;
  } catch {
    // Keep the safe fallback.
  }
  return fallback;
};

const Admin = () => {
  const { user } = useAuth();
  const { section = "dashboard" } = useParams();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [planDrafts, setPlanDrafts] = useState<Record<string, PlanDraft>>({});
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>(emptySettings);
  const [stats, setStats] = useState({
    users: 0,
    activeSubscriptions: 0,
    resources: 0,
    notes: 0,
    copyChecks: 0,
    conversations: 0,
    messages: 0,
    targets: 0,
  });
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [resourceSearch, setResourceSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");

  const [subscriptionEmail, setSubscriptionEmail] = useState("");
  const [subscriptionPlanId, setSubscriptionPlanId] = useState("");
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState("");
  const [subscriptionAction, setSubscriptionAction] = useState<"grant" | "revoke">("grant");

  const [planName, setPlanName] = useState("");
  const [planSlug, setPlanSlug] = useState("");
  const [planPrice, setPlanPrice] = useState("");
  const [planDuration, setPlanDuration] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [course, setCourse] = useState("CA");
  const [level, setLevel] = useState("Foundation");
  const [subject, setSubject] = useState("");
  const [chapter, setChapter] = useState("");
  const [accessTier, setAccessTier] = useState("free");
  const [source, setSource] = useState("EduElite");
  const [editingResourceId, setEditingResourceId] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceSubject, setResourceSubject] = useState("");
  const [resourceAccess, setResourceAccess] = useState("free");

  const load = useCallback(async () => {
    setLoading(true);
    const [
      profilesResult,
      subscriptionsResult,
      plansResult,
      paymentsResult,
      resourcesResult,
      auditResult,
      settingsResult,
      notesResult,
      copyChecksResult,
      conversationsResult,
      messagesResult,
      targetsResult,
    ] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("subscriptions").select("*").order("created_at", { ascending: false }),
      supabase.from("subscription_plans").select("*").order("sort_order"),
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
      supabase.from("resource_catalog").select("*").order("created_at", { ascending: false }),
      supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("app_settings").select("*"),
      supabase.from("notes").select("id", { count: "exact", head: true }),
      supabase.from("copy_checks").select("id", { count: "exact", head: true }),
      supabase.from("conversations").select("id", { count: "exact", head: true }),
      supabase.from("messages").select("id", { count: "exact", head: true }),
      supabase.from("study_targets").select("id", { count: "exact", head: true }),
    ]);

    const error = [
      profilesResult.error,
      subscriptionsResult.error,
      plansResult.error,
      paymentsResult.error,
      resourcesResult.error,
      auditResult.error,
      settingsResult.error,
      notesResult.error,
      copyChecksResult.error,
      conversationsResult.error,
      messagesResult.error,
      targetsResult.error,
    ].find(Boolean);
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    const profileRows = profilesResult.data ?? [];
    const subscriptionRows = subscriptionsResult.data ?? [];
    const planRows = plansResult.data ?? [];
    const paymentRows = paymentsResult.data ?? [];
    const resourceRows = resourcesResult.data ?? [];
    const settingRows = settingsResult.data ?? [];

    setProfiles(profileRows);
    setSubscriptions(subscriptionRows);
    setPlans(planRows);
    setPayments(paymentRows);
    setResources(resourceRows);
    setAuditLogs(auditResult.data ?? []);
    setStats({
      users: profileRows.length,
      activeSubscriptions: subscriptionRows.filter(
        (subscription) =>
          subscription.status === "active" &&
          (!subscription.expires_at || new Date(subscription.expires_at).getTime() > Date.now()),
      ).length,
      resources: resourceRows.length,
      notes: notesResult.count ?? 0,
      copyChecks: copyChecksResult.count ?? 0,
      conversations: conversationsResult.count ?? 0,
      messages: messagesResult.count ?? 0,
      targets: targetsResult.count ?? 0,
    });

    setPlanDrafts(
      Object.fromEntries(
        planRows.map((plan) => [
          plan.id,
          {
            name: plan.name,
            price: (plan.price_paise / 100).toFixed(0),
            duration: plan.duration_days ? String(plan.duration_days) : "",
            active: plan.is_active,
          },
        ]),
      ),
    );

    const paymentSetting = settingRows.find((setting) => setting.key === "payment");
    const platformSetting = settingRows.find((setting) => setting.key === "platform");
    const paymentValue = (paymentSetting?.value ?? {}) as Record<string, unknown>;
    const platformValue = (platformSetting?.value ?? {}) as Record<string, unknown>;
    setSettingsDraft({
      supportEmail: String(platformValue.support_email ?? emptySettings.supportEmail),
      fampayUpi: String(paymentValue.fampay_upi ?? emptySettings.fampayUpi),
      manualReview: paymentValue.manual_review !== false,
      maintenance: platformValue.maintenance === true,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const profileById = useMemo(
    () => new Map(profiles.map((profile) => [profile.user_id, profile])),
    [profiles],
  );

  const filteredProfiles = profiles.filter((profile) => {
    const query = userSearch.toLowerCase();
    return `${profile.display_name ?? ""} ${profile.email ?? ""} ${profile.exam_track}`.toLowerCase().includes(query);
  });

  const filteredPayments = payments.filter((payment) => {
    const profile = profileById.get(payment.user_id);
    return `${payment.utr ?? ""} ${payment.status} ${profile?.email ?? ""}`.toLowerCase().includes(paymentSearch.toLowerCase());
  });

  const filteredResources = resources.filter((resource) =>
    `${resource.title} ${resource.subject} ${resource.source}`.toLowerCase().includes(resourceSearch.toLowerCase()),
  );

  const filteredAudit = auditLogs.filter((log) =>
    `${log.action} ${log.entity_type} ${JSON.stringify(log.details)}`.toLowerCase().includes(auditSearch.toLowerCase()),
  );

  const paidRevenue = payments
    .filter((payment) => payment.status === "paid")
    .reduce((total, payment) => total + payment.amount_paise, 0);

  const updateAccountStatus = async (profile: ProfileRow, accountStatus: string) => {
    const { error } = await supabase
      .from("profiles")
      .update({ account_status: accountStatus })
      .eq("user_id", profile.user_id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setProfiles((rows) =>
      rows.map((row) => (row.user_id === profile.user_id ? { ...row, account_status: accountStatus } : row)),
    );
    toast.success("Account status updated.");
  };

  const manageSubscription = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subscriptionEmail.trim()) {
      toast.error("Enter a user Gmail address.");
      return;
    }
    if (subscriptionAction === "grant" && !subscriptionPlanId) {
      toast.error("Select a subscription plan.");
      return;
    }
    const { data, error } = await supabase.functions.invoke("admin-manage-subscription", {
      body: {
        email: subscriptionEmail.trim(),
        action: subscriptionAction,
        plan_id: subscriptionAction === "grant" ? subscriptionPlanId : undefined,
        expires_at: subscriptionAction === "grant" && subscriptionExpiresAt
          ? new Date(subscriptionExpiresAt).toISOString()
          : undefined,
      },
    });
    if (error) {
      toast.error(await parseError(error, "Subscription update failed."));
      return;
    }
    toast.success(data?.message ?? "Subscription updated.");
    setSubscriptionEmail("");
    setSubscriptionExpiresAt("");
    load();
  };

  const updateSubscriptionStatus = async (subscription: SubscriptionRow, status: string) => {
    const { error } = await supabase
      .from("subscriptions")
      .update({ status })
      .eq("id", subscription.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSubscriptions((rows) =>
      rows.map((row) => (row.id === subscription.id ? { ...row, status } : row)),
    );
  };

  const updatePlanDraft = (id: string, patch: Partial<PlanDraft>) => {
    setPlanDrafts((drafts) => ({
      ...drafts,
      [id]: { ...drafts[id], ...patch },
    }));
  };

  const savePlan = async (plan: PlanRow) => {
    const draft = planDrafts[plan.id];
    if (!draft || !draft.name.trim() || Number(draft.price) <= 0) {
      toast.error("Enter a valid plan name and price.");
      return;
    }
    const { error } = await supabase
      .from("subscription_plans")
      .update({
        name: draft.name.trim(),
        price_paise: Math.round(Number(draft.price) * 100),
        duration_days: draft.duration ? Number(draft.duration) : null,
        is_active: draft.active,
      })
      .eq("id", plan.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Plan updated.");
    load();
  };

  const addPlan = async (event: React.FormEvent) => {
    event.preventDefault();
    const slug = planSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const price = Number(planPrice);
    if (!planName.trim() || !slug || price <= 0) {
      toast.error("Enter a plan name, slug and valid price.");
      return;
    }
    const { error } = await supabase.from("subscription_plans").insert({
      name: planName.trim(),
      slug,
      price_paise: Math.round(price * 100),
      duration_days: planDuration ? Number(planDuration) : null,
      description: "Admin-created subscription plan.",
      benefits: ["Pro platform access"],
      is_active: true,
      sort_order: plans.length + 1,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Plan added.");
    setPlanName("");
    setPlanSlug("");
    setPlanPrice("");
    setPlanDuration("");
    load();
  };

  const verifyPayment = async (payment: PaymentRow, action: "approve" | "reject") => {
    const { data, error } = await supabase.functions.invoke("admin-verify-payment", {
      body: {
        payment_id: payment.id,
        action,
        note: action === "reject" ? "Rejected by admin" : "Verified by admin",
      },
    });
    if (error) {
      toast.error(await parseError(error, "Payment verification failed."));
      return;
    }
    toast.success(data?.message ?? "Payment updated.");
    load();
  };

  const uploadBulk = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || files.length === 0 || !subject.trim()) {
      toast.error("Choose PDF files and enter a subject.");
      return;
    }
    setUploading(true);
    let uploaded = 0;
    const failures: string[] = [];
    for (const [index, file] of files.entries()) {
      setUploadProgress(`Uploading ${index + 1} of ${files.length}: ${file.name}`);
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "-");
      const path = `admin/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("resource-files")
        .upload(path, file, { contentType: "application/pdf", upsert: false });
      if (uploadError) {
        failures.push(`${file.name}: ${uploadError.message}`);
        continue;
      }
      const title = file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim();
      const { error: insertError } = await supabase.from("resource_catalog").insert({
        title: title || file.name,
        course,
        level,
        subject: subject.trim(),
        chapter: chapter.trim(),
        resource_type: "PDF",
        access_tier: accessTier,
        file_path: path,
        source: source.trim() || "EduElite",
        is_published: true,
        created_by: user.id,
      });
      if (insertError) {
        failures.push(`${file.name}: ${insertError.message}`);
        await supabase.storage.from("resource-files").remove([path]);
        continue;
      }
      uploaded += 1;
    }
    setUploading(false);
    setUploadProgress("");
    setFiles([]);
    if (uploaded > 0) {
      toast.success(`${uploaded} resource${uploaded === 1 ? "" : "s"} uploaded`);
      load();
    }
    if (failures.length > 0) {
      toast.error(`${failures.length} upload${failures.length === 1 ? "" : "s"} failed: ${failures[0]}`);
    }
  };

  const startResourceEdit = (resource: ResourceRow) => {
    setEditingResourceId(resource.id);
    setResourceTitle(resource.title);
    setResourceSubject(resource.subject);
    setResourceAccess(resource.access_tier);
  };

  const saveResource = async () => {
    if (!editingResourceId || !resourceTitle.trim() || !resourceSubject.trim()) {
      toast.error("Enter a title and subject.");
      return;
    }
    const { error } = await supabase
      .from("resource_catalog")
      .update({
        title: resourceTitle.trim(),
        subject: resourceSubject.trim(),
        access_tier: resourceAccess,
      })
      .eq("id", editingResourceId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setEditingResourceId("");
    toast.success("Resource updated.");
    load();
  };

  const togglePublished = async (resource: ResourceRow) => {
    const { error } = await supabase
      .from("resource_catalog")
      .update({ is_published: !resource.is_published })
      .eq("id", resource.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(resource.is_published ? "Resource hidden." : "Resource published.");
    load();
  };

  const deleteResource = async (resource: ResourceRow) => {
    if (resource.file_path) {
      const { error: storageError } = await supabase.storage
        .from("resource-files")
        .remove([resource.file_path]);
      if (storageError) {
        toast.error(storageError.message);
        return;
      }
    }
    const { error } = await supabase.from("resource_catalog").delete().eq("id", resource.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Resource deleted.");
    load();
  };

  const saveSettings = async () => {
    if (!user) return;
    const updates = [
      supabase.from("app_settings").upsert({
        key: "payment",
        value: { provider: "fampay", fampay_upi: settingsDraft.fampayUpi, manual_review: settingsDraft.manualReview },
        updated_by: user.id,
      }),
      supabase.from("app_settings").upsert({
        key: "platform",
        value: { maintenance: settingsDraft.maintenance, support_email: settingsDraft.supportEmail },
        updated_by: user.id,
      }),
    ];
    const results = await Promise.all(updates);
    const error = results.find((result) => result.error)?.error;
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Settings saved.");
  };

  const sectionTitle = {
    dashboard: "Dashboard",
    users: "User Management",
    subscriptions: "Subscription Management",
    pricing: "Pricing Management",
    resources: "Resource Management",
    "bulk-upload": "Bulk Upload",
    payments: "Payment & Transactions",
    analytics: "Analytics",
    settings: "Settings",
    audit: "Audit Logs",
  }[section] ?? "Admin";

  return (
    <PageTransition>
      <div className="flex min-h-screen bg-background">
        <AdminSidebar />
        <main className="min-w-0 flex-1 px-4 pb-10 pt-20 sm:px-6 lg:px-10 lg:pt-10">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-primary">Admin control centre</p>
                <h1 className="mt-2 font-display text-3xl font-bold">{sectionTitle}</h1>
              </div>
              <button onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
              </button>
            </div>

            {loading ? (
              <div className="mt-8 grid place-items-center rounded-2xl border border-border p-16 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : (
              <>
                {section === "dashboard" && (
                  <div className="mt-6">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        ["Users", stats.users, Users],
                        ["Active plans", stats.activeSubscriptions, CreditCard],
                        ["Resources", stats.resources, BookOpen],
                        ["Revenue", formatCurrency(paidRevenue), Database],
                      ].map(([label, value, Icon]) => (
                        <div key={String(label)} className="rounded-2xl border border-border bg-card p-4">
                          <Icon className="h-4 w-4 text-primary" />
                          <p className="mt-3 text-2xl font-bold">{String(value)}</p>
                          <p className="text-xs text-muted-foreground">{String(label)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-6 grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl border border-border bg-card p-5">
                        <h2 className="font-semibold">Platform activity</h2>
                        <div className="mt-4 grid grid-cols-2 gap-3">
                          {[
                            ["Notes", stats.notes],
                            ["Copy checks", stats.copyChecks],
                            ["Chats", stats.conversations],
                            ["Messages", stats.messages],
                            ["Targets", stats.targets],
                            ["Payments", payments.length],
                          ].map(([label, value]) => (
                            <div key={String(label)} className="rounded-xl bg-muted/40 p-3">
                              <p className="text-xl font-bold">{String(value)}</p>
                              <p className="text-xs text-muted-foreground">{String(label)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-border bg-card p-5">
                        <h2 className="font-semibold">Recent audit actions</h2>
                        <div className="mt-4 space-y-2">
                          {auditLogs.slice(0, 5).map((log) => (
                            <div key={log.id} className="rounded-xl border border-border/60 p-3">
                              <p className="text-sm font-medium">{log.action}</p>
                              <p className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString()}</p>
                            </div>
                          ))}
                          {auditLogs.length === 0 && <p className="text-sm text-muted-foreground">No audit activity yet.</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {section === "users" && (
                  <section className="mt-6 rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2 rounded-xl border border-border px-3">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name, email or course" className="w-full bg-transparent py-3 text-sm outline-none" />
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[800px] text-left text-sm">
                        <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-3">Name</th><th>Email</th><th>Course</th><th>Joined</th><th>Status</th></tr></thead>
                        <tbody>
                          {filteredProfiles.map((profile) => (
                            <tr key={profile.id} className="border-b border-border/60">
                              <td className="py-3">{profile.display_name || "Student"}</td>
                              <td>{profile.email || "—"}</td>
                              <td>{profile.exam_track}</td>
                              <td>{new Date(profile.created_at).toLocaleDateString()}</td>
                              <td>
                                <select value={profile.account_status} onChange={(event) => updateAccountStatus(profile, event.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
                                  <option value="active">Active</option>
                                  <option value="suspended">Suspended</option>
                                  <option value="disabled">Disabled</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {section === "subscriptions" && (
                  <div className="mt-6 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
                    <section className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="font-semibold">Grant or revoke Pro</h2>
                      <form onSubmit={manageSubscription} className="mt-4 space-y-3">
                        <input value={subscriptionEmail} onChange={(event) => setSubscriptionEmail(event.target.value)} type="email" placeholder="Student Gmail" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                        <select value={subscriptionAction} onChange={(event) => setSubscriptionAction(event.target.value as "grant" | "revoke")} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm">
                          <option value="grant">Grant Pro</option>
                          <option value="revoke">Revoke Pro</option>
                        </select>
                        {subscriptionAction === "grant" && (
                          <>
                            <select value={subscriptionPlanId} onChange={(event) => setSubscriptionPlanId(event.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm">
                              <option value="">Select plan</option>
                              {plans.filter((plan) => plan.is_active).map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · {formatCurrency(plan.price_paise)}</option>)}
                            </select>
                            <input value={subscriptionExpiresAt} onChange={(event) => setSubscriptionExpiresAt(event.target.value)} type="datetime-local" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                          </>
                        )}
                        <button className="w-full rounded-xl bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground">
                          {subscriptionAction === "grant" ? "Grant Pro Membership" : "Revoke Pro Membership"}
                        </button>
                      </form>
                    </section>
                    <section className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="font-semibold">Subscription records</h2>
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-3">User</th><th>Plan</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead>
                          <tbody>
                            {subscriptions.map((subscription) => (
                              <tr key={subscription.id} className="border-b border-border/60">
                                <td className="py-3">{profileById.get(subscription.user_id)?.email ?? subscription.user_id}</td>
                                <td>{subscription.plan}</td>
                                <td>{subscription.status}</td>
                                <td>{subscription.expires_at ? new Date(subscription.expires_at).toLocaleString() : "No expiry"}</td>
                                <td>
                                  <select value={subscription.status} onChange={(event) => updateSubscriptionStatus(subscription, event.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
                                    <option value="active">Active</option>
                                    <option value="expired">Expired</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                )}

                {section === "pricing" && (
                  <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.8fr]">
                    <section className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="font-semibold">Plans</h2>
                      <div className="mt-4 grid gap-3">
                        {plans.map((plan) => {
                          const draft = planDrafts[plan.id];
                          if (!draft) return null;
                          return (
                            <div key={plan.id} className="rounded-xl border border-border p-4">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <input value={draft.name} onChange={(event) => updatePlanDraft(plan.id, { name: event.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                                <input value={draft.price} onChange={(event) => updatePlanDraft(plan.id, { price: event.target.value })} type="number" min="1" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                                <input value={draft.duration} onChange={(event) => updatePlanDraft(plan.id, { duration: event.target.value })} type="number" min="1" placeholder="Duration days (blank = lifetime)" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(event) => updatePlanDraft(plan.id, { active: event.target.checked })} /> Active</label>
                              </div>
                              <button onClick={() => savePlan(plan)} className="mt-3 rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Save plan</button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                    <section className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="font-semibold">Add plan</h2>
                      <form onSubmit={addPlan} className="mt-4 space-y-3">
                        <input value={planName} onChange={(event) => setPlanName(event.target.value)} placeholder="Plan name" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                        <input value={planSlug} onChange={(event) => setPlanSlug(event.target.value)} placeholder="slug-name" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                        <input value={planPrice} onChange={(event) => setPlanPrice(event.target.value)} type="number" min="1" placeholder="Price in INR" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                        <input value={planDuration} onChange={(event) => setPlanDuration(event.target.value)} type="number" min="1" placeholder="Duration days (blank = lifetime)" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                        <button className="w-full rounded-xl bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground">Add plan</button>
                      </form>
                    </section>
                  </div>
                )}

                {(section === "resources" || section === "bulk-upload") && (
                  <div className="mt-6 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
                    {section === "bulk-upload" && (
                      <section className="rounded-2xl border border-border bg-card p-5">
                        <h2 className="flex items-center gap-2 font-semibold"><Upload className="h-4 w-4 text-primary" /> Bulk PDF upload</h2>
                        <form onSubmit={uploadBulk} className="mt-4 grid gap-3 sm:grid-cols-2">
                          <select value={course} onChange={(event) => setCourse(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm">{["CA", "CS", "CMA"].map((item) => <option key={item}>{item}</option>)}</select>
                          <select value={level} onChange={(event) => setLevel(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm">{["Foundation", "Inter", "Final", "Executive", "Professional"].map((item) => <option key={item}>{item}</option>)}</select>
                          <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Subject" className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                          <input value={chapter} onChange={(event) => setChapter(event.target.value)} placeholder="Chapter" className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                          <select value={accessTier} onChange={(event) => setAccessTier(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm"><option value="free">Free</option><option value="pro">Pro</option></select>
                          <input value={source} onChange={(event) => setSource(event.target.value)} placeholder="Teacher / source" className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                          <input type="file" accept="application/pdf" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="sm:col-span-2 text-sm" />
                          <button disabled={uploading} className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                            {uploading ? uploadProgress : `Upload ${files.length || ""} PDF${files.length === 1 ? "" : "s"}`}
                          </button>
                        </form>
                      </section>
                    )}
                    <section className="rounded-2xl border border-border bg-card p-5">
                      <div className="flex items-center gap-2 rounded-xl border border-border px-3">
                        <Search className="h-4 w-4 text-muted-foreground" />
                        <input value={resourceSearch} onChange={(event) => setResourceSearch(event.target.value)} placeholder="Search resources" className="w-full bg-transparent py-3 text-sm outline-none" />
                      </div>
                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        {filteredResources.map((resource) => (
                          <article key={resource.id} className="rounded-xl border border-border p-4">
                            {editingResourceId === resource.id ? (
                              <div className="space-y-2">
                                <input value={resourceTitle} onChange={(event) => setResourceTitle(event.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                                <input value={resourceSubject} onChange={(event) => setResourceSubject(event.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                                <select value={resourceAccess} onChange={(event) => setResourceAccess(event.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="free">Free</option><option value="pro">Pro</option></select>
                                <button onClick={saveResource} className="rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground">Save</button>
                              </div>
                            ) : (
                              <>
                                <h3 className="font-semibold">{resource.title}</h3>
                                <p className="mt-1 text-xs text-muted-foreground">{resource.course} · {resource.level} · {resource.subject}</p>
                                <div className="mt-4 flex flex-wrap gap-2">
                                  <button onClick={() => startResourceEdit(resource)} className="rounded-lg border border-border px-3 py-2 text-xs">Edit</button>
                                  <button onClick={() => togglePublished(resource)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs">
                                    {resource.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    {resource.is_published ? "Hide" : "Publish"}
                                  </button>
                                  <button onClick={() => deleteResource(resource)} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-3 py-2 text-xs text-destructive"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                                </div>
                              </>
                            )}
                          </article>
                        ))}
                      </div>
                    </section>
                  </div>
                )}

                {section === "payments" && (
                  <section className="mt-6 rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2 rounded-xl border border-border px-3">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <input value={paymentSearch} onChange={(event) => setPaymentSearch(event.target.value)} placeholder="Search UTR, email or status" className="w-full bg-transparent py-3 text-sm outline-none" />
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[900px] text-left text-sm">
                        <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-3">User</th><th>Provider</th><th>UTR</th><th>Amount</th><th>Status</th><th>Submitted</th><th>Action</th></tr></thead>
                        <tbody>
                          {filteredPayments.map((payment) => (
                            <tr key={payment.id} className="border-b border-border/60">
                              <td className="py-3">{profileById.get(payment.user_id)?.email ?? payment.user_id}</td>
                              <td>{payment.provider}</td>
                              <td className="font-mono">{payment.utr ?? "—"}</td>
                              <td>{formatCurrency(payment.amount_paise)}</td>
                              <td>{payment.status}</td>
                              <td>{new Date(payment.created_at).toLocaleString()}</td>
                              <td>
                                {payment.status === "manual_review" ? (
                                  <div className="flex gap-2">
                                    <button onClick={() => verifyPayment(payment, "approve")} className="inline-flex items-center gap-1 rounded-lg bg-success px-3 py-1.5 text-xs text-success-foreground"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
                                    <button onClick={() => verifyPayment(payment, "reject")} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs text-destructive"><XCircle className="h-3.5 w-3.5" /> Reject</button>
                                  </div>
                                ) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {section === "analytics" && (
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      ["Registered users", stats.users, Users],
                      ["Active memberships", stats.activeSubscriptions, CreditCard],
                      ["Paid revenue", formatCurrency(paidRevenue), Database],
                      ["Resource usage", stats.resources, BarChart3],
                    ].map(([label, value, Icon]) => (
                      <div key={String(label)} className="rounded-2xl border border-border bg-card p-5">
                        <Icon className="h-5 w-5 text-primary" />
                        <p className="mt-4 text-2xl font-bold">{String(value)}</p>
                        <p className="text-xs text-muted-foreground">{String(label)}</p>
                      </div>
                    ))}
                    <div className="rounded-2xl border border-border bg-card p-5 sm:col-span-2">
                      <h2 className="font-semibold">Membership plan distribution</h2>
                      <div className="mt-4 space-y-3">
                        {plans.map((plan) => {
                          const count = subscriptions.filter((subscription) => subscription.plan_id === plan.id && subscription.status === "active").length;
                          return <div key={plan.id} className="flex items-center justify-between rounded-xl bg-muted/40 p-3"><span className="text-sm">{plan.name}</span><strong>{count}</strong></div>;
                        })}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-border bg-card p-5 sm:col-span-2">
                      <h2 className="font-semibold">Payment status</h2>
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        {["manual_review", "paid", "failed"].map((status) => (
                          <div key={status} className="rounded-xl bg-muted/40 p-3"><p className="text-xl font-bold">{payments.filter((payment) => payment.status === status).length}</p><p className="text-xs text-muted-foreground">{status}</p></div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {section === "settings" && (
                  <section className="mt-6 max-w-2xl rounded-2xl border border-border bg-card p-5">
                    <h2 className="font-semibold">Platform settings</h2>
                    <div className="mt-4 space-y-3">
                      <input value={settingsDraft.supportEmail} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, supportEmail: event.target.value }))} type="email" placeholder="Support email" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                      <input value={settingsDraft.fampayUpi} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, fampayUpi: event.target.value }))} placeholder="FamPay UPI ID" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settingsDraft.manualReview} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, manualReview: event.target.checked }))} /> Require manual payment review</label>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settingsDraft.maintenance} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, maintenance: event.target.checked }))} /> Maintenance mode</label>
                      <button onClick={saveSettings} className="rounded-xl bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground">Save settings</button>
                    </div>
                  </section>
                )}

                {section === "audit" && (
                  <section className="mt-6 rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2 rounded-xl border border-border px-3">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <input value={auditSearch} onChange={(event) => setAuditSearch(event.target.value)} placeholder="Search audit actions" className="w-full bg-transparent py-3 text-sm outline-none" />
                    </div>
                    <div className="mt-4 space-y-2">
                      {filteredAudit.map((log) => (
                        <div key={log.id} className="rounded-xl border border-border/60 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div><p className="font-semibold">{log.action}</p><p className="mt-1 text-xs text-muted-foreground">{log.entity_type} · {log.entity_id ?? "—"}</p></div>
                            <span className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString()}</span>
                          </div>
                          <pre className="mt-3 overflow-x-auto rounded-lg bg-muted/40 p-3 text-[10px]">{JSON.stringify(log.details, null, 2)}</pre>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </PageTransition>
  );
};

export default Admin;
