import { Link } from "react-router-dom";
import { Snowflake } from "lucide-react";
import logoSymbol from "@/assets/eduelite-logo-concept-a.webp";
import { WINTER_THEME } from "@/lib/winterTheme";

/** EduElite's open-book E: learning, progress, and achievement in one symbol. */
export const LogoMark = ({ size = 36, className = "" }: { size?: number; className?: string }) => (
  <img
    src={logoSymbol}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    className={`object-contain ${className}`}
  />
);

export const Logo = ({ to = "/", size = 32 }: { to?: string; size?: number }) => (
  <Link to={to} className="group flex items-center gap-2.5" aria-label="EduElite home">
    <span className="relative inline-flex shrink-0">
      <LogoMark size={size} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105" />
      {WINTER_THEME && (
        <Snowflake
          aria-hidden="true"
          className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 text-sky-400 drop-shadow-[0_1px_2px_rgba(125,180,225,0.65)]"
        />
      )}
    </span>
    <span className="font-display text-lg font-bold sm:text-xl">
      Edu<span className="text-primary">Elite</span>
    </span>
  </Link>
);