import { useEffect, useMemo, useState } from "react";
import { BookOpen, Download, ExternalLink, FileText, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { PageTransition } from "@/components/PageTransition";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { supabase } from "@/integrations/supabase/client";

type Resource = {
  id: string;
  title: string;
  course: string;
  level: string;
  subject: string;
  chapter: string;
  resource_type: string;
  access_tier: string;
  file_path: string | null;
  external_url: string | null;
  source: string;
  is_published: boolean;
};

const NotesHub = () => {
  const { user } = useAuth();
  const { active, loading: subscriptionLoading } = useSubscription();
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [course, setCourse] = useState("All");
  const [level, setLevel] = useState("All");
  const [subject, setSubject] = useState("All");
  const [access, setAccess] = useState("All");

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("resource_catalog")
      .select("*")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          toast.error(error.message);
          setLoading(false);
          return;
        }
        setResources(data ?? []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const subjects = useMemo(
    () => ["All", ...Array.from(new Set(resources.map((resource) => resource.subject))).sort()],
    [resources],
  );

  const filtered = resources.filter((resource) => {
    const haystack = `${resource.title} ${resource.subject} ${resource.chapter} ${resource.source}`.toLowerCase();
    return (
      (!search || haystack.includes(search.toLowerCase())) &&
      (course === "All" || resource.course === course) &&
      (level === "All" || resource.level === level) &&
      (subject === "All" || resource.subject === subject) &&
      (access === "All" || resource.access_tier === access)
    );
  });

  const openResource = async (resource: Resource) => {
    if (resource.access_tier === "pro" && !active && !user) {
      toast.error("Full Platform Access is required for this resource.");
      return;
    }
    if (resource.external_url && resource.access_tier !== "pro") {
      window.open(resource.external_url, "_blank", "noopener,noreferrer");
      return;
    }
    if (!resource.file_path && !resource.external_url) {
      toast.error("This resource is not available yet.");
      return;
    }
    // Files live in a private bucket; the edge function checks the access
    // tier (free = open, pro = active subscription/admin) and returns a
    // short-lived signed URL. Open the tab first so popup blockers allow it.
    const tab = window.open("", "_blank");
    const { data, error } = await supabase.functions.invoke("resource-download", {
      body: { resource_id: resource.id },
    });
    if (error || !data?.url) {
      tab?.close();
      let message = "This resource is not available yet.";
      try {
        const body = await (error as { context?: Response } | null)?.context?.json();
        if (body?.error) message = body.error;
      } catch {
        // Keep the safe fallback message.
      }
      toast.error(message);
      return;
    }
    if (tab) {
      tab.opener = null;
      tab.location.href = data.url;
    } else {
      window.open(data.url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
          <div className="mx-auto max-w-6xl">
            <section className="rounded-3xl border border-border/70 bg-gradient-to-br from-primary/15 via-card to-accent/10 p-6 sm:p-10">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    <BookOpen className="h-3.5 w-3.5" /> Notes Hub
                  </span>
                  <h1 className="mt-4 font-display text-4xl sm:text-5xl">Every study resource, in one place.</h1>
                  <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
                    Search foundation and intermediate PDFs, ebooks, short notes and exam resources.
                    The listing is free to browse; Pro resource downloads unlock with Full Platform Access.
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-background/75 p-4 backdrop-blur">
                  <p className="text-xs uppercase tracking-widest text-muted-foreground">Full Platform Access</p>
                  <p className="mt-1 font-display text-3xl font-bold">₹99 <span className="text-sm font-normal text-muted-foreground">one-time plan</span></p>
                  <Button asChild size="sm" className="mt-3 w-full rounded-xl">
                    <Link to="/pro">View plan</Link>
                  </Button>
                </div>
              </div>
            </section>

            <section className="mt-6 rounded-2xl border border-border bg-card p-4 shadow-elevated">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label className="lg:col-span-2 flex items-center gap-2 rounded-xl border border-border bg-background px-3">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search title, subject or teacher"
                    className="w-full bg-transparent py-3 text-sm outline-none"
                  />
                </label>
                <select value={course} onChange={(event) => setCourse(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-3 text-sm">
                  {["All", "CA", "CS", "CMA"].map((item) => <option key={item}>{item}</option>)}
                </select>
                <select value={level} onChange={(event) => setLevel(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-3 text-sm">
                  {["All", "Foundation", "Inter", "Final", "Executive", "Professional"].map((item) => <option key={item}>{item}</option>)}
                </select>
                <select value={subject} onChange={(event) => setSubject(event.target.value)} className="rounded-xl border border-border bg-background px-3 py-3 text-sm">
                  {subjects.map((item) => <option key={item}>{item}</option>)}
                </select>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {["All", "free", "pro"].map((item) => (
                  <button
                    key={item}
                    onClick={() => setAccess(item)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${access === item ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                  >
                    {item === "All" ? "All access" : item === "free" ? "Free resources" : "Pro resources"}
                  </button>
                ))}
              </div>
            </section>

            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{loading ? "Loading resources…" : `${filtered.length} resource${filtered.length === 1 ? "" : "s"} found`}</p>
              {user && active && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                  <ShieldCheck className="h-3.5 w-3.5" /> Full access active
                </span>
              )}
            </div>

            {loading ? (
              <div className="mt-4 h-32 animate-pulse rounded-2xl bg-muted" />
            ) : filtered.length === 0 ? (
              <section className="mt-4 rounded-2xl border border-dashed border-border p-10 text-center">
                <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
                <h2 className="mt-4 text-lg font-semibold">No resources match this filter</h2>
                <p className="mt-1 text-sm text-muted-foreground">Try another course, level or subject.</p>
              </section>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((resource) => (
                  <article key={resource.id} className="rounded-2xl border border-border bg-card p-5 shadow-elevated">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <FileText className="h-5 w-5" />
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${resource.access_tier === "free" ? "bg-success/10 text-success" : "bg-primary/10 text-primary"}`}>
                        {resource.access_tier === "free" ? "Free" : "Pro"}
                      </span>
                    </div>
                    <h2 className="mt-4 font-semibold">{resource.title}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{resource.course} · {resource.level} · {resource.subject}</p>
                    {resource.chapter && <p className="mt-2 text-xs text-muted-foreground">{resource.chapter}</p>}
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{resource.resource_type} · {resource.source}</span>
                      <Button
                        size="sm"
                        variant={resource.access_tier === "pro" && !active ? "outline" : "default"}
                        disabled={subscriptionLoading}
                        onClick={() => openResource(resource)}
                        className="rounded-lg"
                      >
                        {resource.external_url ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                        Open
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <section className="mt-8 rounded-2xl border border-border bg-gradient-to-r from-primary/10 to-accent/10 p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" /> ₹99 Full Platform Access</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Unlock the complete Notes Hub downloads and Pro study tools. Pay by UPI on the Pro page; access activates after payment verification.</p>
                </div>
                <Button asChild variant="outline" className="rounded-xl"><Link to="/pro">View Pro plan</Link></Button>
              </div>
            </section>
          </div>
        </main>
      </div>
    </PageTransition>
  );
};

export default NotesHub;
