import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";

/**
 * Hosted official ICAI papers (RTP / PYQ question papers / suggested answers)
 * from resource_catalog, grouped attempt-wise.
 *
 * Listing metadata is public (catalog public-read) so students can discover
 * every paper; the PDFs live in the private `resource-files` bucket and
 * downloads go through the resource-download edge function, which enforces
 * the Pro tier (login + active subscription, or admin) before minting a
 * short-lived signed URL. MTP question/answer papers are not hosted here —
 * ICAI serves those only behind student login on the BoS MTP portal.
 */

export type IcaiPaperType = "all" | "rtp" | "pyq" | "sa" | "mtp1" | "mtp2";

type CatalogPaper = {
  id: string;
  title: string;
  level: string;
  subject: string;
  chapter: string;
  access_tier: string;
  source: string;
};

const ATTEMPT_ORDER = [
  "January 2027", "September 2026", "May 2026", "January 2026",
  "September 2025", "May 2025", "January 2025", "September 2024",
  "June 2024", "May 2024",
];

const TYPE_MATCH: Record<string, (chapter: string) => boolean> = {
  rtp: (c) => c.startsWith("RTP"),
  pyq: (c) => c.startsWith("PYQ Question Paper"),
  sa: (c) => c.startsWith("PYQ Suggested Answers"),
};

const TYPE_BADGE = (chapter: string) =>
  chapter.startsWith("RTP")
    ? "RTP"
    : chapter.startsWith("PYQ Suggested Answers")
      ? "Suggested Answers"
      : "PYQ";

const ATTEMPT_ALIAS: Record<string, string> = {
  "Jan 2027": "January 2027", "Sep 2026": "September 2026", "May 2026": "May 2026",
  "Jan 2026": "January 2026", "Sep 2025": "September 2025", "May 2025": "May 2025",
  "Jan 2025": "January 2025", "Sep 2024": "September 2024", "Jun 2024": "June 2024",
  "May 2024": "May 2024",
};

const attemptOf = (chapter: string) =>
  ATTEMPT_ORDER.find((a) => chapter.includes(a)) ?? "Other attempts";

export const IcaiPapersLibrary = ({
  course,
  type,
  subject,
  attempt,
}: {
  course: string;
  type: IcaiPaperType;
  subject: string;
  attempt: string;
}) => {
  const { active, loading: subscriptionLoading } = useSubscription();
  const [papers, setPapers] = useState<CatalogPaper[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("resource_catalog")
      .select("id, title, level, subject, chapter, access_tier, source")
      .eq("is_published", true)
      .eq("source", "ICAI")
      .order("title", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        setLoading(false);
        setPapers(error ? [] : ((data ?? []) as CatalogPaper[]));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const level = course === "CA Foundation" ? "Foundation" : course === "CA Inter" ? "Inter" : null;

  const grouped = useMemo(() => {
    if (!level || type === "mtp1" || type === "mtp2") return [];
    const filtered = papers.filter((p) => {
      if (p.level !== level) return false;
      if (type !== "all" && !TYPE_MATCH[type]?.(p.chapter)) return false;
      if (subject !== "all" && p.subject.replace(" and ", " & ") !== subject) return false;
      if (attempt !== "all" && !p.chapter.includes(ATTEMPT_ALIAS[attempt] ?? attempt)) return false;
      return true;
    });
    return ATTEMPT_ORDER.map((a) => ({
      attempt: a,
      items: filtered.filter((p) => attemptOf(p.chapter) === a),
    })).filter((g) => g.items.length > 0);
  }, [papers, level, type, subject, attempt]);

  const total = grouped.reduce((n, g) => n + g.items.length, 0);

  const download = async (paper: CatalogPaper) => {
    const tab = window.open("", "_blank");
    const { data, error } = await supabase.functions.invoke("resource-download", {
      body: { resource_id: paper.id },
    });
    if (error || !data?.url) {
      tab?.close();
      let message = "This paper is not available yet.";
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

  if (type === "mtp1" || type === "mtp2") return null;
  if (loading) return <div className="mt-6 h-32 animate-pulse rounded-xl bg-muted" />;
  if (total === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">Official ICAI papers on EduEliteAI</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {total} paper{total === 1 ? "" : "s"} hosted here, attempt-wise. Browsing the
        library is free; downloads are part of Pro. The same official papers are
        available free of charge from ICAI's BOS Knowledge Portal.
      </p>
      {grouped.map((group) => (
        <div key={group.attempt} className="mt-6">
          <h3 className="font-semibold">{group.attempt} attempt</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {group.items.map((paper) => {
              const locked = paper.access_tier === "pro" && !active;
              return (
                <article key={paper.id} className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                      <FileText className="h-5 w-5" />
                    </span>
                    <span className="flex gap-1.5">
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-primary">
                        {TYPE_BADGE(paper.chapter)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                        {locked && <Lock className="h-3 w-3" />}
                        Pro
                      </span>
                    </span>
                  </div>
                  <h4 className="mt-3 font-semibold">{paper.title}</h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {paper.subject} · {paper.chapter} · Source: ICAI
                  </p>
                  <div className="mt-4 flex justify-end">
                    <Button
                      size="sm"
                      variant={locked ? "outline" : "default"}
                      disabled={subscriptionLoading}
                      onClick={() => download(paper)}
                      className="rounded-lg"
                    >
                      {locked ? <Lock className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                      {locked ? "Pro Download" : "Download"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
};
