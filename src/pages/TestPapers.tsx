import { useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Download,
  ExternalLink,
  BookOpen,
  Clock,
  Award,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { MobileNav } from "@/components/MobileNav";
import { PageTransition } from "@/components/PageTransition";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COURSES,
  SUBJECTS,
  ATTEMPTS,
  PAPER_TYPE_LABELS,
  getPapers,
  type Course,
  type PaperType,
} from "@/data/papers";
import { useSubscription } from "@/hooks/useSubscription";
import { supabase } from "@/integrations/supabase/client";

type TypeFilter = PaperType | "all";

const TYPE_TABS: { id: TypeFilter; label: string; icon: string }[] = [
  { id: "all", label: "All", icon: "🗂️" },
  { id: "mtp1", label: "MTP I", icon: "⏱️" },
  { id: "mtp2", label: "MTP II", icon: "⏱️" },
  { id: "rtp", label: "RTP", icon: "📝" },
  { id: "pyq", label: "PYQ", icon: "📜" },
];

const TYPE_ICONS: Record<PaperType, string> = {
  rtp: "📝",
  mtp1: "⏱️",
  mtp2: "⏱️",
  pyq: "📜",
};

/** A test paper uploaded to the resource catalog (Notes Hub shape). */
type CatalogPaper = {
  id: string;
  title: string;
  course: string;
  level: string;
  subject: string;
  chapter: string;
  resource_type: string;
  access_tier: string;
  external_url: string | null;
  source: string;
};

const TEST_PAPER_PATTERN = /\b(mtp|rtp|pyq|mock|test\s*paper|previous\s*year)\b/i;

const TestPapers = () => {
  const { active, loading: subscriptionLoading } = useSubscription();
  const [course, setCourse] = useState<Course>("CA Inter");
  const [type, setType] = useState<TypeFilter>("all");
  const [subject, setSubject] = useState<string>("all");
  const [attempt, setAttempt] = useState<string>("all");
  const [catalogPapers, setCatalogPapers] = useState<CatalogPaper[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Uploaded test papers live in resource_catalog alongside Notes Hub
  // resources; pick out the MTP/RTP/PYQ-shaped rows. Downloads go through
  // the same resource-download signed-URL flow as NotesHub.
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("resource_catalog")
      .select(
        "id, title, course, level, subject, chapter, resource_type, access_tier, external_url, source",
      )
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        setCatalogLoading(false);
        if (error) {
          // Catalog is a bonus section here; the ICAI listing below still
          // works, so don't block the page on a catalog read failure.
          setCatalogPapers([]);
          return;
        }
        setCatalogPapers(
          (data ?? []).filter((row) =>
            TEST_PAPER_PATTERN.test(
              `${row.title} ${row.chapter ?? ""} ${row.resource_type ?? ""}`,
            ),
          ),
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const papers = useMemo(() => {
    const types: PaperType[] =
      type === "all" ? ["mtp1", "mtp2", "rtp", "pyq"] : [type];
    const list = types.flatMap((t) =>
      getPapers(
        course,
        t,
        subject === "all" ? undefined : subject,
        attempt === "all" ? undefined : attempt,
      ),
    );
    // Newest attempt first (ATTEMPTS is already newest-first).
    return list.sort(
      (a, b) => ATTEMPTS.indexOf(a.attempt) - ATTEMPTS.indexOf(b.attempt),
    );
  }, [course, type, subject, attempt]);

  const subjects = SUBJECTS[course];

  const openCatalogPaper = async (resource: CatalogPaper) => {
    if (resource.external_url && resource.access_tier !== "pro") {
      window.open(resource.external_url, "_blank", "noopener,noreferrer");
      return;
    }
    // Same flow as NotesHub: private bucket, edge function checks the
    // access tier and returns a short-lived signed URL. Open the tab
    // first so popup blockers allow it.
    const tab = window.open("", "_blank");
    const { data, error } = await supabase.functions.invoke("resource-download", {
      body: { resource_id: resource.id },
    });
    if (error || !data?.url) {
      tab?.close();
      let message = "This test paper is not available yet.";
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
      <div className="flex min-h-screen bg-background">
        <DashboardSidebar />
        <MobileNav />
        <main className="min-w-0 flex-1 px-4 pb-24 pt-20 sm:px-6 lg:px-10 lg:py-10">
          <div className="mx-auto max-w-5xl">
            {/* Header */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <ClipboardList />
              </span>
              <div>
                <h1 className="font-display text-3xl">Test Papers</h1>
                <p className="text-sm text-muted-foreground">
                  MTP, RTP & PYQ — official ICAI test papers, attempt-wise with answer keys.
                </p>
              </div>
            </div>

            {/* Course selector */}
            <div className="mt-6 flex flex-wrap gap-2">
              {COURSES.map((c) => (
                <Button
                  key={c}
                  variant={course === c ? "default" : "outline"}
                  onClick={() => {
                    setCourse(c);
                    setSubject("all");
                  }}
                  className="rounded-xl"
                >
                  {c}
                </Button>
              ))}
            </div>

            {/* Type tabs */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {TYPE_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setType(t.id)}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    type === t.id
                      ? "border-primary bg-primary/10 shadow-sm"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div className="text-2xl">{t.icon}</div>
                  <div className="mt-1 font-semibold">{t.label}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {t.id === "all" ? "All test papers" : PAPER_TYPE_LABELS[t.id]}
                  </div>
                </button>
              ))}
            </div>

            {/* Subject & Attempt filters */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                <Select value={subject} onValueChange={setSubject}>
                  <SelectTrigger className="w-56 rounded-xl">
                    <SelectValue placeholder="All subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All subjects</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s.paperNo} value={s.name}>
                        {s.paperNo} — {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Select value={attempt} onValueChange={setAttempt}>
                  <SelectTrigger className="w-44 rounded-xl">
                    <SelectValue placeholder="All attempts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All attempts</SelectItem>
                    {ATTEMPTS.map((a) => (
                      <SelectItem key={a} value={a}>
                        {a}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-sm text-muted-foreground">
                {papers.length} paper{papers.length === 1 ? "" : "s"} found
              </p>
            </div>

            {/* Papers list (official ICAI listing from src/data/papers.ts) */}
            <div className="mt-6 space-y-3">
              {papers.length === 0 ? (
                <div className="rounded-xl border border-dashed p-10 text-center">
                  <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
                  <h3 className="mt-3 font-semibold">No test papers yet</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Papers for this combination are being added. Check the BOS portal meanwhile.
                  </p>
                  <Button asChild variant="outline" className="mt-4 rounded-xl">
                    <a
                      href="https://boslive.icai.org"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="mr-2 h-4 w-4" />
                      Open BOS Portal
                    </a>
                  </Button>
                </div>
              ) : (
                papers.map((paper) => (
                  <div
                    key={paper.id}
                    className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 shadow-sm"
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-xl">
                      {TYPE_ICONS[paper.type]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold">{paper.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Award className="h-3.5 w-3.5" />
                          {paper.attempt}
                        </span>
                        <span>{paper.subject}</span>
                        {paper.marks && <span>{paper.marks} marks</span>}
                        {paper.duration && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {paper.duration}
                          </span>
                        )}
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                          {PAPER_TYPE_LABELS[paper.type]}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant="outline" className="rounded-xl">
                        <a href={paper.pdfUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-2 h-4 w-4" />
                          Paper
                        </a>
                      </Button>
                      {paper.answerKeyUrl && (
                        <Button
                          asChild
                          variant="outline"
                          className="rounded-xl border-green-500/40 bg-green-500/10 text-green-700 hover:bg-green-500/20 dark:text-green-400"
                        >
                          <a
                            href={paper.answerKeyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Award className="mr-2 h-4 w-4" />
                            Answer Key
                          </a>
                        </Button>
                      )}
                      <Button asChild className="rounded-xl">
                        <a
                          href={paper.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                        >
                          <Download className="mr-2 h-4 w-4" />
                          PDF
                        </a>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Uploaded test papers (resource_catalog, signed-URL download) */}
            <h2 className="mt-10 font-semibold text-lg">Uploaded test papers</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              MTP / RTP / PYQ PDFs uploaded to EduEliteAI — the listing is free to browse,
              and downloads through the platform are part of Pro.
            </p>
            {catalogLoading ? (
              <div className="mt-4 h-32 animate-pulse rounded-xl bg-muted" />
            ) : catalogPapers.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed p-8 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" />
                <h3 className="mt-3 font-semibold">No uploaded test papers yet</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  When MTP, RTP or PYQ PDFs are uploaded, they will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {catalogPapers.map((resource) => (
                  <article
                    key={resource.id}
                    className="rounded-xl border bg-card p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                        <FileText className="h-5 w-5" />
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                          resource.access_tier === "free"
                            ? "bg-success/10 text-success"
                            : "bg-primary/10 text-primary"
                        }`}
                      >
                        {resource.access_tier === "free" ? "Free" : "Pro"}
                      </span>
                    </div>
                    <h3 className="mt-3 font-semibold">{resource.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {resource.course} · {resource.level} · {resource.subject}
                    </p>
                    {resource.chapter && (
                      <p className="mt-1 text-xs text-muted-foreground">{resource.chapter}</p>
                    )}
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        {resource.resource_type} · {resource.source}
                      </span>
                      <Button
                        size="sm"
                        variant={
                          resource.access_tier === "pro" && !active ? "outline" : "default"
                        }
                        disabled={subscriptionLoading}
                        onClick={() => openCatalogPaper(resource)}
                        className="rounded-lg"
                      >
                        {resource.external_url ? (
                          <ExternalLink className="h-3.5 w-3.5" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        Open
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* Info note */}
            <div className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
              <p className="font-medium">📚 About these test papers</p>
              <p className="mt-1 text-muted-foreground">
                RTP, MTP & PYQ are published by ICAI's Board of Studies for student practice.
                Source:{" "}
                <a
                  href="https://boslive.icai.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  BOS Knowledge Portal
                </a>
                . Attempt each paper under timed conditions, then check against the official
                answer keys. The library listing is free to browse; downloads through EduEliteAI
                are part of Pro, and the same official papers are available free of charge from
                ICAI's BOS Knowledge Portal.
              </p>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
};

export default TestPapers;
