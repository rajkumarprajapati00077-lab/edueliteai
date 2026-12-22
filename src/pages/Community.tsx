import { MessageCircle, Send, Users, ShieldCheck, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PageTransition } from "@/components/PageTransition";
import { Button } from "@/components/ui/button";

const communities = [
  {
    name: "EduElite Telegram",
    description: "Announcements, exam updates, study resources and quick peer discussions.",
    href: "https://t.me/ICAIINTERXD",
    icon: Send,
    label: "Join Telegram",
  },
  {
    name: "WhatsApp Doubt Group",
    description: "Ask subject doubts, share progress and solve questions with fellow students.",
    href: "https://chat.whatsapp.com/JMpheyqP3klBh6vphG0a5Y?s=cl&p=a&mlu=0",
    icon: MessageCircle,
    label: "Join WhatsApp",
  },
];

const Community = () => (
  <PageTransition>
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
        <div className="mx-auto max-w-5xl">
          <div className="rounded-3xl border border-border/70 bg-gradient-to-br from-primary/15 via-card to-accent/10 p-6 sm:p-10">
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Users className="h-3.5 w-3.5" /> Student community
            </span>
            <h1 className="mt-4 font-display text-4xl sm:text-5xl">Learn together. Clear doubts faster.</h1>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
              Choose the community that fits your study flow. Telegram is ideal for updates and resources;
              WhatsApp is built for fast doubt-solving conversations.
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {communities.map((community) => (
              <section key={community.name} className="rounded-2xl border border-border bg-card p-6 shadow-elevated">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <community.icon className="h-6 w-6" />
                </div>
                <h2 className="mt-5 text-xl font-semibold">{community.name}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{community.description}</p>
                <Button asChild className="btn-3d mt-6 w-full rounded-xl">
                  <a href={community.href} target="_blank" rel="noreferrer">
                    {community.label} <Sparkles className="h-4 w-4" />
                  </a>
                </Button>
              </section>
            ))}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ["Stay focused", "Keep discussions exam-oriented and avoid spam."],
              ["Share responsibly", "Do not post copyrighted paid material or private data."],
              ["Respect everyone", "Helpful, polite and student-friendly behaviour only."],
            ].map(([title, detail]) => (
              <div key={title} className="rounded-xl border border-border/70 bg-muted/30 p-4">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  </PageTransition>
);

export default Community;
