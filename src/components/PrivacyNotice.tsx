import { forwardRef } from "react";
import { ShieldCheck, Lock, GraduationCap } from "lucide-react";

/**
 * Single source of truth for the privacy promise.
 * Rendered ONLY at the bottom of the landing page.
 * Uses forwardRef so framer-motion / Radix wrappers can attach refs safely.
 */
export const PrivacyNotice = forwardRef<HTMLDivElement, { className?: string }>(
  ({ className = "" }, ref) => (
  <div ref={ref} className={`glass-strong rounded-3xl p-6 md:p-8 shadow-3d ${className}`}>
    <div className="flex items-center gap-3">
      <div className="h-11 w-11 shrink-0 rounded-2xl bg-gradient-primary grid place-items-center glow-primary">
        <ShieldCheck className="h-5 w-5 text-primary-foreground" />
      </div>
      <div>
        <p className="font-display text-lg font-semibold">Your privacy is part of the pedagogy.</p>
        <p className="text-xs text-muted-foreground mt-0.5">A clear, one-line promise from the EduEliteAI team.</p>
      </div>
    </div>
    <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
      We use AI for one purpose only — to help CA, CS and CMA students prepare better for their exams.
      Your notes, chats and study targets stay inside your account. We never sell your information and
      never share it for advertising. When you use an AI feature, the content you submit is processed by
      third-party AI providers to generate the response, so please do not enter sensitive personal
      information. Read the full policy for details.
    </p>
    <div className="mt-5 grid sm:grid-cols-3 gap-3">
      <div className="rounded-xl glass p-3 flex items-start gap-2">
        <Lock className="h-4 w-4 text-primary mt-0.5" />
        <div>
          <p className="text-xs font-semibold">Account-private</p>
          <p className="text-[11px] text-muted-foreground">Notes & chats visible only to you.</p>
        </div>
      </div>
      <div className="rounded-xl glass p-3 flex items-start gap-2">
        <GraduationCap className="h-4 w-4 text-primary mt-0.5" />
        <div>
          <p className="text-xs font-semibold">Education-only AI</p>
          <p className="text-[11px] text-muted-foreground">Used solely for exam prep guidance.</p>
        </div>
      </div>
      <div className="rounded-xl glass p-3 flex items-start gap-2">
        <ShieldCheck className="h-4 w-4 text-primary mt-0.5" />
        <div>
          <p className="text-xs font-semibold">Honest AI disclosure</p>
          <p className="text-[11px] text-muted-foreground">AI providers process what you submit — details in our policy.</p>
        </div>
      </div>
    </div>
  </div>
  )
);
PrivacyNotice.displayName = "PrivacyNotice";