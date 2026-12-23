import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BookOpen, Brain, CalendarDays, FileCheck2, FileText, LockKeyhole, MessageCircle, Music2, Network, Snowflake, Sparkles, Timer, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { PageTransition } from "@/components/PageTransition";
import { FloatingProfileButton } from "@/components/FloatingProfileButton";
import { PrivacyNotice } from "@/components/PrivacyNotice";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import studentImage from "@/assets/home-study.webp";
import icaiLogo from "@/assets/authorities/icai.webp";
import icsiLogo from "@/assets/authorities/icsi.webp";
import icmaiLogo from "@/assets/authorities/icmai.webp";
import { WINTER_THEME } from "@/lib/winterTheme";

const institutes = [
  { name: "ICAI", course: "CA", logo: icaiLogo, href: "https://www.icai.org/" },
  { name: "ICSI", course: "CS", logo: icsiLogo, href: "https://www.icsi.edu/" },
  { name: "ICMAI", course: "CMA", logo: icmaiLogo, href: "https://icmai.in/" },
];

const tools = [
  { icon: BookOpen, to: "/syllabus", title: "Syllabus", detail: "Chapter by chapter", number: "01" },
  { icon: MessageCircle, to: "/chat", title: "AI Tutor", detail: "Ask anything", number: "02" },
  { icon: FileText, to: "/notes", title: "Notes", detail: "Make it stick", number: "03" },
  { icon: Brain, to: "/quiz", title: "Quizzes", detail: "Test yourself", number: "04" },
  { icon: CalendarDays, to: "/calendar", title: "Planner", detail: "Your next step", number: "05" },
  { icon: Network, to: "/inter-linkage", title: "Concept links", detail: "Connect ideas", number: "06" },
  { icon: Timer, to: "/survival-planner", title: "Exam sprint", detail: "Stay on track", number: "07" },
  { icon: Music2, to: "/pro", title: "Focus music", detail: "Pro library", number: "08", pro: true },
  { icon: FileCheck2, to: "/copy-checker", title: "AI Paper Copy Checker", detail: "One free check", number: "09" },
  { icon: BookOpen, to: "/notes-hub", title: "Notes Hub", detail: "PDFs · ebooks", number: "10", public: true },
  { icon: Users, to: "/community", title: "Community", detail: "Telegram · WhatsApp", number: "11", public: true },
];

const Landing = () => {
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const path = (to: string, publicRoute = false) => publicRoute || user ? to : "/auth";

  return (
    <PageTransition>
      <div className="min-h-screen overflow-x-hidden bg-background">
        <Navbar />
        <FloatingProfileButton />
        <main>
          <section className="relative border-b border-border/70 px-4 pb-14 pt-28 sm:px-7 sm:pt-32 lg:pb-20" aria-labelledby="home-title">
            {WINTER_THEME && (
              <div aria-hidden="true" className="winter-hero-glow pointer-events-none absolute inset-0" />
            )}
            <div className="relative mx-auto max-w-6xl">
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }} className="mb-8 flex flex-col gap-6 lg:mb-10 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="mb-4 flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 border-b border-primary/50 pb-2 text-xs font-semibold uppercase text-primary">
                      <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> CA · CS · CMA workspace
                    </div>
                    {WINTER_THEME && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/70 bg-sky-100/80 px-2.5 py-1 text-[11px] font-semibold text-sky-800 shadow-3d">
                        <Snowflake className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                        Winter Study Season
                      </span>
                    )}
                  </div>
                  <h1 id="home-title" className="font-display text-5xl leading-[0.98] sm:text-6xl lg:text-7xl">EduElite<span className="text-primary">.</span></h1>
                  <p className="mt-3 max-w-md text-sm text-muted-foreground sm:text-base">One place to learn, practise and prepare.</p>
                </div>
                <Button asChild size="lg" className="w-fit gap-3 rounded-full font-semibold shadow-3d transition-transform hover:-translate-y-1">
                  <Link to={path("/dashboard")}>{user ? "Open workspace" : "Start studying"}<ArrowRight className="h-4 w-4" /></Link>
                </Button>
              </motion.div>

              <div className="grid gap-4 lg:grid-cols-[1.05fr_1.7fr] lg:gap-5">
                <Link to={path("/ai-tools")} className="group relative flex min-h-64 flex-col justify-between overflow-hidden rounded-xl bg-card shadow-elevated sm:min-h-72 lg:min-h-full" aria-label="Explore AI study tools">
                  <img src={studentImage} alt="Student studying with books and laptop" width={1536} height={1024} fetchPriority="high" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                  <span className="relative m-5 w-fit rounded-full border border-foreground/20 bg-background/70 px-2.5 py-1 text-[10px] font-semibold uppercase text-foreground backdrop-blur-lg">Your study desk</span>
                  <div className="relative flex items-end justify-between gap-3 p-5 sm:p-7">
                    <div><h2 className="font-display text-3xl text-foreground sm:text-4xl">A better way to focus.</h2><p className="mt-1 text-xs text-foreground/80">Explore all AI tools</p></div>
                    <ArrowRight className="h-6 w-6 shrink-0 text-foreground transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>

                <div id="services" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3" aria-label="Study tools">
                  {tools.map((tool, index) => (
                    <motion.div key={tool.to} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.045 }}>
                      <Link to={path(tool.to, "public" in tool && tool.public)} className="group relative flex h-36 flex-col justify-between overflow-hidden rounded-xl border border-border/70 bg-card/55 p-4 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:bg-card hover:shadow-elevated sm:h-40" aria-label={tool.title}>
                        <div className="flex items-start justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-110"><tool.icon className="h-5 w-5" strokeWidth={1.8} /></span><span className="text-[10px] text-muted-foreground">{"pro" in tool && tool.pro ? <span className="inline-flex items-center gap-1 text-primary"><LockKeyhole className="h-3 w-3" /> PRO</span> : tool.number}</span></div>
                        <div><h3 className="text-sm font-semibold sm:text-base">{tool.title}</h3><p className="mt-0.5 text-[11px] text-muted-foreground">{tool.detail}</p></div>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2 text-[11px] text-muted-foreground"><Sparkles className="h-3.5 w-3.5 text-primary" /> Built for independent CA, CS & CMA preparation.</div>
            </div>
          </section>
          <section className="border-b border-border/70 py-8" aria-label="Course institute references">
            <div className="mx-auto max-w-6xl px-4 sm:px-7"><p className="mb-4 text-xs font-semibold uppercase text-muted-foreground">Explore your course · independent references, not endorsements</p></div>
            <div className="institute-marquee overflow-hidden" aria-label="ICAI, ICSI and ICMAI official course references">
              <div className="institute-track flex gap-3">
                {[...institutes, ...institutes].map((institute, index) => (
                  <a key={`${institute.name}-${index}`} href={institute.href} target="_blank" rel="noreferrer" aria-label={`${institute.course} course reference — ${institute.name} official website`} tabIndex={index >= institutes.length ? -1 : undefined} aria-hidden={index >= institutes.length ? true : undefined} className="glass flex w-64 shrink-0 items-center gap-4 rounded-xl px-5 py-3 transition-colors hover:bg-card">
                    <span className="institute-logo flex h-12 w-12 shrink-0 items-center justify-center rounded-xl p-1.5 shadow-3d"><img src={institute.logo} alt={`${institute.name} logo`} loading="lazy" decoding="async" width={48} height={48}
 className="max-h-full max-w-full object-contain" /></span>
                    <span><strong className="block text-sm">{institute.course}</strong><span className="text-xs text-muted-foreground">{institute.name}</span></span>
                  </a>
                ))}
              </div>
            </div>
          </section>
          <section id="features" className="scroll-mt-24 px-4 py-14 sm:px-7" aria-labelledby="how-title">
            <div className="mx-auto max-w-6xl">
              <h2 id="how-title" className="font-display text-3xl sm:text-4xl">How it works</h2>
              <ol className="mt-6 grid gap-3 sm:grid-cols-3">
                {[
                  ["1", "Pick your course", "CA, CS or CMA — level and attempt date."],
                  ["2", "Study with AI", "Syllabus, notes, tutor and quizzes in one place."],
                  ["3", "Track your attempt", "Live countdown and planner keep you on pace."],
                ].map(([n, t, d], i) => (
                  <motion.li key={n} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="tool-tile rounded-xl border border-border/70 bg-card/60 p-5">
                    <span className="font-display text-3xl text-primary">{n}</span>
                    <h3 className="mt-2 text-base font-semibold">{t}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                  </motion.li>
                ))}
              </ol>
              <p className="mt-6 text-sm text-muted-foreground">Core study tools are free with an account, and the papers library is free to browse — downloads are part of Pro.</p>
              <Button asChild variant="outline" className="mt-4 rounded-full"><Link to="/pro">Explore Pro <ArrowRight className="h-4 w-4" /></Link></Button>
            </div>
          </section>
          <section className="px-4 pb-12 sm:px-7" aria-label="Privacy"><div className="mx-auto max-w-5xl"><PrivacyNotice /></div></section>
          <section className="border-t border-border/50 px-4 pb-12 pt-10 sm:px-7 sm:pt-14" aria-labelledby="corporate-world-title">
            <div className="mx-auto max-w-6xl">
              <div className="flex flex-col items-center gap-3 text-center">
                <p className="text-xs font-semibold uppercase text-muted-foreground">CA · CS · CMA</p>
                <h2 id="corporate-world-title" className="font-display text-3xl sm:text-4xl">Tomorrow’s corporate leaders.</h2>
                <span className="h-px w-12 bg-accent" aria-hidden="true" />
              </div>
            </div>
          </section>
          <footer className="relative overflow-hidden bg-gradient-to-b from-emerald-950 via-[#06351f] to-emerald-950 text-emerald-50">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent" />
            <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[42rem] -translate-x-1/2 rounded-full bg-emerald-400/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-0 h-72 w-72 rounded-full bg-teal-300/10 blur-3xl" />
            <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-7 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
              <div>
                <p className="font-display text-2xl font-bold text-white">Edu<span className="text-amber-300">Elite</span>AI</p>
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-emerald-100/75">One workspace for your entire CA, CS and CMA preparation — AI tools, papers, notes and planners, built for students.</p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-emerald-200/80">CA · CS · CMA</p>
              </div>
              <nav aria-label="Explore">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-emerald-200/90">Explore</h3>
                <ul className="mt-4 space-y-2.5 text-sm">
                  <li><Link to="/" className="text-emerald-100/75 transition hover:text-white">Home</Link></li>
                  <li><Link to="/pro" className="text-emerald-100/75 transition hover:text-white">Pricing</Link></li>
                  <li><Link to="/#features" className="text-emerald-100/75 transition hover:text-white">Features</Link></li>
                  <li><Link to="/papers" className="text-emerald-100/75 transition hover:text-white">Papers</Link></li>
                </ul>
              </nav>
              <nav aria-label="Study">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-emerald-200/90">Study</h3>
                <ul className="mt-4 space-y-2.5 text-sm">
                  <li><Link to="/notes-hub" className="text-emerald-100/75 transition hover:text-white">Notes Hub</Link></li>
                  <li><Link to="/teachers" className="text-emerald-100/75 transition hover:text-white">Teachers</Link></li>
                  <li><Link to="/test-papers" className="text-emerald-100/75 transition hover:text-white">Test Papers</Link></li>
                  <li><Link to="/lectures" className="text-emerald-100/75 transition hover:text-white">Lectures</Link></li>
                </ul>
              </nav>
              <nav aria-label="Company">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-emerald-200/90">Company</h3>
                <ul className="mt-4 space-y-2.5 text-sm">
                  <li><Link to="/info/about" className="text-emerald-100/75 transition hover:text-white">About</Link></li>
                  <li><Link to="/info/contact" className="text-emerald-100/75 transition hover:text-white">Contact</Link></li>
                  <li><Link to="/privacy" className="text-emerald-100/75 transition hover:text-white">Privacy</Link></li>
                  <li><Link to="/privacy#disclaimer" className="text-emerald-100/75 transition hover:text-white">Disclaimer</Link></li>
                  <li><Link to="/info/terms" className="text-emerald-100/75 transition hover:text-white">Terms</Link></li>
                </ul>
              </nav>
            </div>
            <div className="relative border-t border-white/10">
              <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-emerald-100/65 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <span>© 2026 EduEliteAI · Team Apex AI Academy · Not sponsored or endorsed by ICAI, ICSI or ICMAI</span>
                <a href="mailto:axoflyr@proton.me" className="transition hover:text-white">axoflyr@proton.me</a>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </PageTransition>
  );
};

export default Landing;
