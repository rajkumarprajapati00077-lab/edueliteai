import { Link, useNavigate, useParams } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CreditCard,
  Database,
  LayoutDashboard,
  ReceiptText,
  Settings,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { Logo } from "@/components/Logo";

const sections = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "users", label: "User Management", icon: Users },
  { id: "subscriptions", label: "Subscriptions", icon: CreditCard },
  { id: "pricing", label: "Pricing", icon: ReceiptText },
  { id: "resources", label: "Resources", icon: BookOpen },
  { id: "bulk-upload", label: "Bulk Upload", icon: Upload },
  { id: "payments", label: "Payments", icon: Database },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "audit", label: "Audit Logs", icon: ShieldCheck },
];

export const AdminSidebar = () => {
  const { section = "dashboard" } = useParams();
  const navigate = useNavigate();

  return (
    <>
      <aside className="hidden h-screen w-72 shrink-0 flex-col border-r border-border/50 bg-card/70 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="px-2">
          <Logo />
          <p className="mt-3 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Admin control centre</p>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1 overflow-y-auto">
          {sections.map((item) => {
            const active = section === item.id;
            return (
              <Link
                key={item.id}
                to={`/admin/${item.id}`}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  active
                    ? "bg-gradient-primary text-primary-foreground glow-primary"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="rounded-2xl border border-border/60 bg-muted/40 p-4">
          <p className="text-xs font-semibold">Authorized administrator</p>
          <p className="mt-1 break-all text-[10px] text-muted-foreground">rajkumar.prajapati00077@gmail.com</p>
        </div>
      </aside>
      <div className="fixed left-3 right-3 top-3 z-40 flex items-center gap-3 rounded-2xl border border-border/60 bg-card/90 p-2 shadow-elevated backdrop-blur-xl lg:hidden">
        <span className="pl-2 text-sm font-semibold">Admin</span>
        <select
          value={section}
          onChange={(event) => navigate(`/admin/${event.target.value}`)}
          className="ml-auto rounded-xl border border-border bg-background px-3 py-2 text-sm"
        >
          {sections.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>
    </>
  );
};
