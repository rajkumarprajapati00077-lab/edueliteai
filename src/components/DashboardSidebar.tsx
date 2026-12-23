import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, MessageSquareCode, CalendarDays, User as UserIcon, Settings, FileText, Library, Network, Timer, Music as MusicIcon, Brain, Sparkles, FileCheck2, ScrollText, PlayCircle, Users, BookOpen, ShieldCheck, GraduationCap, ClipboardList } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useStreak } from "@/hooks/useStreak";
import { useAuth } from "@/contexts/AuthContext";
import { isAdminEmail } from "@/components/RequireAdmin";

const items = [
  { to: "/dashboard", icon: LayoutDashboard, label: "Overview" },
  { to: "/chat", icon: MessageSquareCode, label: "AI Tutor" },
  { to: "/ai-tools", icon: Sparkles, label: "AI Tools Hub" },
  { to: "/calendar", icon: CalendarDays, label: "Study Calendar" },
  { to: "/notes", icon: FileText, label: "Notes Library" },
  { to: "/syllabus", icon: Library, label: "Syllabus Sheets" },
  { to: "/inter-linkage", icon: Network, label: "Inter-Linkage" },
  { to: "/survival-planner", icon: Timer, label: "Survival Planner" },
  { to: "/quiz", icon: Brain, label: "Quizzes" },
  { to: "/papers", icon: ScrollText, label: "RTP · MTP · PYQ" },
  { to: "/lectures", icon: PlayCircle, label: "Free Lectures" },
  { to: "/teachers", icon: GraduationCap, label: "Teachers" },
  { to: "/test-papers", icon: ClipboardList, label: "Test Papers" },
  { to: "/copy-checker", icon: FileCheck2, label: "Copy Checker" },
  { to: "/notes-hub", icon: BookOpen, label: "Notes Hub" },
  { to: "/community", icon: Users, label: "Community" },
  { to: "/pro", icon: MusicIcon, label: "Focus Music · Pro" },
  { to: "/profile", icon: UserIcon, label: "Profile" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

export const DashboardSidebar = () => {
  const { pathname } = useLocation();
  const streak = useStreak();
  const { user } = useAuth();
  const visibleItems = isAdminEmail(user?.email)
    ? [...items, { to: "/admin", icon: ShieldCheck, label: "Admin Panel" }]
    : items;
  return (
    <aside className="hidden lg:flex w-64 shrink-0 flex-col glass-strong border-r border-border/40 px-4 py-6 h-screen sticky top-0 overflow-hidden">
      <div className="px-2 mb-8 shrink-0">
        <Logo />
      </div>

      <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2 mb-2 shrink-0">Workspace</div>
      <nav className="flex flex-col gap-1 overflow-y-auto min-h-0 flex-1 pr-1">
        {visibleItems.map((it) => {
          const active = pathname === it.to;
          return (
            <Link
              key={it.label}
              to={it.to}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                active
                  ? "bg-gradient-primary text-primary-foreground glow-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              <it.icon className="h-4 w-4" />
              {it.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 pt-4">
        <div className="rounded-xl glass p-4 shadow-3d">
          <p className="text-xs text-muted-foreground">Streak</p>
          <p className="font-display text-2xl font-bold text-gradient">{streak} day{streak === 1 ? "" : "s"} 🔥</p>
          <p className="text-xs text-muted-foreground mt-1">Don't break the chain.</p>
        </div>
      </div>
    </aside>
  );
};