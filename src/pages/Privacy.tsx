import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ExternalLink, Mail, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";

/**
 * Privacy Policy & Disclaimer — EduEliteAI.
 * Written in plain, professional English. Every statement here is intended
 * to be accurate: we do not claim licences we do not hold, and rights
 * owners can reach us through the takedown contact below.
 */

type Section = { id: string; title: string; body: string[] };

const disclaimerSections: Section[] = [
  {
    id: "no-claims",
    title: "No claims or guarantees",
    body: [
      "EduEliteAI makes no claim, promise or guarantee of any kind — including any guarantee of examination results, marks, ranks or admission. Your result depends on your own preparation and on the examining institute.",
      "EduEliteAI is a study-material hub service together with AI tools built by us. We help students organise their preparation in one place; we are not a coaching institute, and we do not conduct classes or examinations.",
    ],
  },
  {
    id: "material-ownership",
    title: "Ownership of study material and community links",
    body: [
      "All study material available through or linked from this platform belongs to its respective owners — the institutes, publishers, faculty members or other rights holders who created it. EduEliteAI does not claim ownership of any third-party material.",
      "Community links (for example Telegram or WhatsApp groups and channels) likewise belong to their respective owners and administrators. We only provide references to them for students' convenience.",
      "Official material — such as ICAI RTP, MTP and PYQ papers — is published by the respective institute for students, and you can obtain it directly from the institute (for ICAI, through its Board of Studies portal) free of charge. Its listing here is only for convenience; you never need EduEliteAI to access official material.",
      "We do not represent that third-party material is licensed to us. If you are a rights owner and believe any material or link should not appear here, please use the takedown contact below and we will review and act on your request.",
    ],
  },
  {
    id: "subscription",
    title: "What a subscription pays for",
    body: [
      "No study material is sold on EduEliteAI, and we do not claim ownership of it. If you choose a paid plan, the subscription charge is for EduEliteAI's own services and AI tools — such as the AI tutor, the AI copy checker, planners and quizzes — and for organised access and convenience: the attempt-wise papers library, search and filters, and downloads through this platform. The library listing is free to browse; downloading hosted papers and resources through EduEliteAI is part of the Pro subscription.",
      "To be plain about it: you do not need a subscription to get official study material. ICAI publishes its RTP, MTP and PYQ papers free of charge on its Board of Studies portal, and other institutes publish their official material on their own websites. A subscription pays for our services, AI tools and the convenience of organised access here — not for the material itself.",
      "Taking a subscription is entirely your own decision. We do not ask, pressure or oblige anyone to subscribe, and the free parts of the platform — including browsing the library listing — remain available without payment. Please decide based on your own judgement and needs.",
    ],
  },
  {
    id: "faculty-reviews",
    title: "Faculty references and student reviews",
    body: [
      "References to CA, CS and CMA faculty members are provided only as a reference for students. Mention of a faculty member does not mean endorsement by EduEliteAI, and it does not mean the faculty member endorses us.",
      "Faculty reviews shown on this platform are bulk student reviews collected from Telegram and are provided exactly as received. We do not verify every review, and we do not state whether any teacher is good or bad, or whether you should or should not join any batch. We only provide the reviews so that you can make your own decision.",
    ],
  },
  {
    id: "batch-links",
    title: "Batch links are not sponsored",
    body: [
      "Batch and lecture links provided on this platform are not sponsored, and we receive no commission for listing them unless expressly stated otherwise. They are provided only for your convenience, so that relevant options are easy to find in one place.",
      "Before enrolling anywhere, please verify the details, fees and terms directly with the respective faculty or institute.",
    ],
  },
  {
    id: "copyright",
    title: "Copyright in this platform",
    body: [
      "The content, design, features and AI tools of this platform are built by EduEliteAI — Team Apex AI Academy — for CA, CS and CMA students. Copyright in the platform itself, including its original content, design and features, remains with EduEliteAI.",
      "This copyright does not extend to third-party study material, institute names and logos, or community content, which remain the property of their respective owners.",
    ],
  },
  {
    id: "institutes",
    title: "No affiliation with any institute",
    body: [
      "EduEliteAI is not sponsored, affiliated with, endorsed by or connected to ICAI, ICSI, ICMAI or any other institute, university or examination body. Institute names are used only to identify the courses our students are preparing for.",
      "For syllabus, notifications, examination rules, results and every official matter, always rely on your institute's official website. We only provide convenience services for students.",
    ],
  },
  {
    id: "ai-output",
    title: "AI output disclaimer",
    body: [
      "Answers, notes, quizzes, plans and copy evaluations generated by our AI tools can be incomplete or incorrect. They are study aids, not official institute communications and not a substitute for the official study material.",
      "Always verify important provisions, figures and dates against the latest official material of your institute before relying on them in an examination.",
    ],
  },
];

const privacySections: Section[] = [
  {
    id: "data-we-collect",
    title: "Information we collect",
    body: [
      "When you create an account, we process your email address and authentication information. To provide the workspace you request, we store your profile details, course and level, target attempt dates, study goals, notes, quiz activity, conversations with the AI tutor and copy-check results.",
      "We do not ask for your passwords to any other service, your bank details, or identity documents. Please never share such information with us or enter it into any AI tool.",
    ],
  },
  {
    id: "how-we-use",
    title: "How we use your information",
    body: [
      "Your information is used only to run your account, provide the study features you use, maintain your progress and streaks, verify subscription payments and improve the reliability of the platform.",
      "We do not sell your personal information, and we do not share it with third parties for advertising.",
    ],
  },
  {
    id: "ai-processing",
    title: "AI processing disclosure",
    body: [
      "When you use an AI feature, the content you submit — your question, notes or uploaded answer copy — is sent to third-party AI providers so that a response can be generated. Some of these providers operate on free tiers, and under their terms submitted content may be processed, retained for a limited period, or used by the provider to improve its models.",
      "Because of this, please do not upload sensitive personal information, financial details, client data or anything confidential into AI features. Upload only the study material needed for the task, and remove your name, roll number and similar identifiers from answer copies where possible.",
    ],
  },
  {
    id: "payments",
    title: "Payments",
    body: [
      "Subscriptions are paid through UPI. Payment is made directly from your UPI app to the UPI ID shown on the Pro page, after which you submit the transaction reference (UTR) in the app. Our team verifies the payment manually against the received amount and reference, and then activates your plan.",
      "We never see or store your UPI PIN, card number or bank credentials. Please keep your payment screenshot and UTR until your plan is activated, and contact us if activation does not happen within a reasonable time.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies and local storage",
    body: [
      "We use browser local storage and essential cookies to keep you signed in, remember your theme and preferences, and keep the app working correctly.",
      "We also use Google Analytics 4 to understand how students use EduEliteAI — for example which pages are visited and which features are used — so we can improve the platform. Google Analytics uses cookies and similar identifiers, and when you are signed in we send it only an anonymous account ID (never your name or email) so visits from the same account can be counted together. We do not sell this data, and we do not use it to show you advertisements. You can block analytics cookies in your browser settings or use Google's Analytics opt-out add-on; the platform will continue to work.",
      "You can clear this storage from your browser settings at any time; doing so will sign you out and reset your local preferences.",
    ],
  },
  {
    id: "storage-security",
    title: "Storage and security",
    body: [
      "Account data is stored with our cloud database provider, with access controls intended to restrict private records to their owner. Uploaded answer copies used for checking are stored privately and are not publicly accessible.",
      "No online service can promise absolute security. Please use a strong, unique password for your EduEliteAI account.",
    ],
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    body: [
      "You can update your profile details and study preferences inside the app. For access to, correction of, or deletion of your account data, contact us using the email below and we will respond within a reasonable time.",
    ],
  },
  {
    id: "takedown",
    title: "Copyright and takedown requests",
    body: [
      "We respect the rights of material owners. If you own material or a community link that appears on EduEliteAI and you would like it removed or corrected, please write to us with the page link, a description of the material and proof of ownership. We will review the request promptly and remove or correct the material where the claim is valid.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: [
      "We may update this Privacy Policy and Disclaimer as the platform grows or as services change. The updated version will be published on this page with a revised date. Continued use of the platform after an update means you accept the revised policy.",
    ],
  },
];

const toc = [
  ["Disclaimer", disclaimerSections],
  ["Privacy Policy", privacySections],
] as const;

export default function Privacy() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [hash]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-5 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Logo />
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-primary hover:underline">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 border-b border-primary/50 pb-2 text-xs font-semibold uppercase tracking-wide text-primary">
            <ShieldCheck className="h-4 w-4" /> Privacy &amp; Disclaimer
          </p>
          <h1 className="mt-5 font-display text-4xl leading-tight sm:text-5xl">
            Clear terms. No claims. Your decision.
          </h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            EduEliteAI is a study-material hub service with AI tools built by Team Apex AI Academy
            for CA, CS and CMA students. This page explains, in plain English, what we do, what we
            do not claim, who owns the material you see here, and how your information is handled.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">Last updated: 23 December 2026</p>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-8 space-y-6 text-sm">
              {toc.map(([group, sections]) => (
                <div key={group}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
                  <ul className="mt-2 space-y-1.5">
                    {sections.map((s) => (
                      <li key={s.id}>
                        <a href={`#${s.id}`} className="text-muted-foreground transition-colors hover:text-foreground">
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>

          <div className="min-w-0">
            <h2 id="disclaimer" className="scroll-mt-8 font-display text-3xl">Disclaimer</h2>
            <div className="mt-6 divide-y divide-border border-y border-border">
              {disclaimerSections.map((s) => (
                <section key={s.id} id={s.id} className="scroll-mt-8 py-7">
                  <h3 className="font-display text-2xl">{s.title}</h3>
                  {s.body.map((p) => (
                    <p key={p.slice(0, 32)} className="mt-3 leading-7 text-muted-foreground">{p}</p>
                  ))}
                </section>
              ))}
            </div>

            <h2 id="privacy-policy" className="mt-14 scroll-mt-8 font-display text-3xl">Privacy Policy</h2>
            <div className="mt-6 divide-y divide-border border-y border-border">
              {privacySections.map((s) => (
                <section key={s.id} id={s.id} className="scroll-mt-8 py-7">
                  <h3 className="font-display text-2xl">{s.title}</h3>
                  {s.body.map((p) => (
                    <p key={p.slice(0, 32)} className="mt-3 leading-7 text-muted-foreground">{p}</p>
                  ))}
                </section>
              ))}
            </div>

            <div className="glass-strong mt-10 rounded-3xl p-6 shadow-3d sm:p-8">
              <h3 className="font-display text-2xl">Contact us</h3>
              <p className="mt-3 leading-7 text-muted-foreground">
                For privacy questions, account-data requests, payment activation help, or copyright
                and takedown requests from rights owners, write to us. Please include the affected
                page link and a short description. Never send passwords, UPI PINs or financial
                credentials.
              </p>
              <a
                href="mailto:axoflyr@proton.me"
                className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
              >
                <Mail className="h-4 w-4" /> axoflyr@proton.me <ExternalLink className="h-4 w-4" />
              </a>
            </div>

            <p className="mt-10 text-xs text-muted-foreground">
              © 2026 EduEliteAI · Team Apex AI Academy · Built for CA, CS and CMA students ·
              Not sponsored or endorsed by ICAI, ICSI or ICMAI
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
