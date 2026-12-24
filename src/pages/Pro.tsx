import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Copy, Mail, QrCode, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { PageTransition } from "@/components/PageTransition";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { trackGaEvent } from "@/lib/analytics";

type Plan = Tables<"subscription_plans">;

const FAMPAY_UPI = "9509565784@fam";

const Pro = () => {
  const { user } = useAuth();
  const { active, loading: subscriptionLoading } = useSubscription();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [utr, setUtr] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          toast.error(error.message);
          setLoading(false);
          return;
        }
        const rows = data ?? [];
        setPlans(rows);
        setSelectedPlanId(rows[0]?.id ?? "");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) ?? plans[0];
  const qrValue = useMemo(() => {
    if (!selectedPlan) return "";
    const amount = (selectedPlan.price_paise / 100).toFixed(2);
    const note = `EduElite ${selectedPlan.name}`;
    return `upi://pay?pa=${FAMPAY_UPI}&pn=EduEliteAI&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
  }, [selectedPlan]);

  const copyUpiId = async () => {
    trackGaEvent("pro_click", { action: "copy_upi", plan_name: selectedPlan?.name, value: selectedPlan ? selectedPlan.price_paise / 100 : undefined, currency: "INR" });
    try {
      await navigator.clipboard.writeText(FAMPAY_UPI);
      setCopied(true);
      toast.success("UPI ID copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Please note the UPI ID manually: " + FAMPAY_UPI);
    }
  };

  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      toast.error("Sign in before submitting a payment.");
      return;
    }
    if (!selectedPlan || !/^[A-Z0-9]{6,30}$/i.test(utr.trim())) {
      toast.error("Enter a valid UTR / transaction reference.");
      return;
    }

    trackGaEvent("checkout_start", { plan_name: selectedPlan.name, value: selectedPlan.price_paise / 100, currency: "INR" });
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke("submit-fampay-payment", {
      body: { plan_id: selectedPlan.id, utr: utr.trim() },
    });
    setSubmitting(false);
    if (error) {
      let message = "Payment submission failed.";
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) message = body.error;
      } catch {
        // Keep the safe fallback message.
      }
      toast.error(message);
      return;
    }

    setSubmitted(true);
    setUtr("");
    toast.success(data?.message ?? "Payment submitted for verification.");
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
          <div className="mx-auto max-w-6xl">
            <div className="text-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" /> EduElite Pro
              </span>
              <h1 className="mt-4 font-display text-4xl sm:text-5xl">Unlock every Pro benefit.</h1>
              <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
                Pay with your FamPay UPI ID, submit the UTR, and the admin will verify the payment before activating Pro.
              </p>
              <p className="mx-auto mt-2 max-w-xl text-xs text-muted-foreground">
                Pro pays for EduEliteAI's services, AI tools and organised access — including
                downloads through the platform. Study material belongs to its owners, and official
                ICAI material is also available free from ICAI.{" "}
                <Link to="/privacy#subscription" className="font-semibold text-primary hover:underline">
                  Read what a subscription pays for
                </Link>
              </p>
              <div className="mx-auto mt-5 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
                {[
                  "1. Choose a plan — the ₹99 Full Platform plan is the most popular",
                  "2. Scan the QR code or pay to the UPI ID (FamPay, GPay, PhonePe — any UPI app works)",
                  "3. After payment, submit your UTR number here — our team will verify it and activate Pro",
                ].map((step) => (
                  <div key={step} className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
                    {step}
                  </div>
                ))}
              </div>
            </div>

            {active && !subscriptionLoading && (
              <div className="mx-auto mt-6 flex max-w-2xl items-center gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm">
                <ShieldCheck className="h-5 w-5 text-success" />
                <div>
                  <p className="font-semibold">Pro Membership is active</p>
                  <p className="text-xs text-muted-foreground">All Pro resources and benefits are unlocked.</p>
                </div>
              </div>
            )}

            <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
              <section className="rounded-3xl border border-border bg-card p-5 shadow-elevated sm:p-7">
                <h2 className="text-xl font-semibold">1. Choose a plan</h2>
                {loading ? (
                  <div className="mt-5 h-32 animate-pulse rounded-2xl bg-muted" />
                ) : (
                  <div className="mt-5 grid gap-3">
                    {plans.map((plan) => {
                      const benefits = Array.isArray(plan.benefits)
                        ? plan.benefits.filter((item): item is string => typeof item === "string")
                        : [];
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => { setSelectedPlanId(plan.id); trackGaEvent("pro_click", { plan_name: plan.name, value: plan.price_paise / 100, currency: "INR" }); }}
                          className={`rounded-2xl border p-4 text-left transition ${
                            selectedPlanId === plan.id
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="font-semibold">{plan.name}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{plan.description}</p>
                            </div>
                            <strong className="font-display text-2xl">
                              ₹{(plan.price_paise / 100).toFixed(0)}
                            </strong>
                          </div>
                          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                            {benefits.map((benefit) => (
                              <li key={benefit} className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Check className="h-3.5 w-3.5 text-success" /> {benefit}
                              </li>
                            ))}
                          </ul>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-3xl border border-border bg-card p-5 shadow-elevated sm:p-7">
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <QrCode className="h-5 w-5 text-primary" /> 2. Pay with FamPay
                </h2>
                {selectedPlan ? (
                  <>
                    <div className="mt-5 grid gap-5 sm:grid-cols-[190px_1fr] sm:items-center">
                      <div className="mx-auto rounded-2xl bg-white p-3">
                        <QRCodeSVG value={qrValue} size={164} level="M" includeMargin />
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-widest text-muted-foreground">FamPay UPI ID</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <p className="break-all font-mono text-lg font-semibold">{FAMPAY_UPI}</p>
                          <Button type="button" variant="outline" size="sm" onClick={copyUpiId} className="rounded-lg">
                            {copied ? <Check className="mr-1 h-3.5 w-3.5 text-success" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
                            {copied ? "Copied" : "Copy"}
                          </Button>
                        </div>
                        <a href={qrValue} onClick={() => trackGaEvent("pro_click", { action: "pay_upi_app", plan_name: selectedPlan?.name, value: selectedPlan ? selectedPlan.price_paise / 100 : undefined, currency: "INR" })} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground sm:hidden">
                          <Smartphone className="h-4 w-4" /> Pay with a UPI app
                        </a>
                        <p className="mt-3 text-sm text-muted-foreground">
                          Scan this QR from any UPI app and pay{" "}
                          <strong className="text-foreground">
                            ₹{(selectedPlan.price_paise / 100).toFixed(0)}
                          </strong>{" "}
                          for {selectedPlan.name}.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={submitPayment} className="mt-6 rounded-2xl border border-border bg-muted/30 p-4">
                      <label className="text-sm font-semibold">3. Submit your UTR / transaction reference</label>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Copy the 12-character UTR from your UPI payment receipt. The admin will verify it before activation.
                      </p>
                      <input
                        value={utr}
                        onChange={(event) => setUtr(event.target.value.toUpperCase())}
                        placeholder="Example: 123456789012"
                        maxLength={30}
                        className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-3 font-mono text-sm outline-none focus:ring-2 focus:ring-primary"
                      />
                      <Button disabled={submitting || !user} className="btn-3d mt-3 h-12 w-full rounded-xl">
                        {submitting ? "Submitting…" : "Submit payment for verification"}
                      </Button>
                      {!user && (
                        <p className="mt-3 text-center text-xs text-muted-foreground">
                          <Link to="/auth" className="font-semibold text-primary">Sign in</Link> to submit your payment.
                        </p>
                      )}
                    </form>

                    {submitted && (
                      <div className="mt-4 flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4">
                        <Clock className="mt-0.5 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-semibold">Payment submitted for review</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Pro activates after the admin verifies the UTR. You will see it immediately when the subscription changes.
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="mt-5 text-sm text-muted-foreground">No subscription plans are available.</p>
                )}
              </section>
            </div>

            <div className="mt-6 rounded-2xl border border-border bg-muted/40 p-5">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <h2 className="font-semibold">Payment verification</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    A personal FamPay UPI ID cannot send an automatic payment webhook. Payments are manually verified by the admin,
                    so Pro is never activated from a QR scan or a self-reported payment alone.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
};

export default Pro;
