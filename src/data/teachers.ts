/**
 * Teachers — official FREE one-shot lecture slots, grouped by level + subject.
 *
 * DEMO DATA (23 Dec 2026): every entry below is a placeholder slot marked
 * `isDemo: true` with `url: null`. No real teacher names or links are listed
 * yet. Raj approves each real entry before it goes live: replace the demo
 * slot with the teacher's name, the chapter/topic covered, and the official
 * free one-shot URL (teacher's own public channel / ICAI BOS only), then set
 * `isDemo: false`.
 *
 * Legit-only rule: only genuinely free, official/public lectures. Never add
 * pirated paid-batch links here.
 *
 * Note: this complements src/data/lectures.ts (Free Lectures = channel/source
 * level cards). Teachers is subject/chapter level: one card per one-shot.
 */

export type TeacherLevel = "CA Inter" | "CA Foundation";

export interface TeacherOneShot {
  id: string;
  teacherName: string;
  level: TeacherLevel;
  subject: string;
  /** Chapter / topic the one-shot covers, e.g. "Full subject revision". */
  topic: string;
  language: string;
  /** Official free one-shot link. `null` = slot not filled yet (demo). */
  url: string | null;
  /** True while this is placeholder/demo data awaiting raj's approval. */
  isDemo: boolean;
}

export const TEACHER_LEVELS: TeacherLevel[] = ["CA Inter", "CA Foundation"];

/** Subject names match src/data/papers.ts SUBJECTS so filters stay consistent. */
export const TEACHER_ONE_SHOTS: TeacherOneShot[] = [
  // ── CA Inter (demo slots — one per subject) ──
  {
    id: "demo-inter-advanced-accounting",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Advanced Accounting",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-inter-corporate-and-other-laws",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Corporate and Other Laws",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-inter-taxation",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Taxation",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-inter-cost-and-management-accounting",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Cost and Management Accounting",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-inter-auditing-and-ethics",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Auditing and Ethics",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-inter-fm-sm",
    teacherName: "Demo Teacher",
    level: "CA Inter",
    subject: "Financial Management & Strategic Management",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  // ── CA Foundation (demo slots — one per subject) ──
  {
    id: "demo-foundation-accounting",
    teacherName: "Demo Teacher",
    level: "CA Foundation",
    subject: "Accounting",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-foundation-business-laws",
    teacherName: "Demo Teacher",
    level: "CA Foundation",
    subject: "Business Laws",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-foundation-quantitative-aptitude",
    teacherName: "Demo Teacher",
    level: "CA Foundation",
    subject: "Quantitative Aptitude",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
  {
    id: "demo-foundation-business-economics",
    teacherName: "Demo Teacher",
    level: "CA Foundation",
    subject: "Business Economics",
    topic: "Full subject one-shot revision (demo slot)",
    language: "Hindi / English",
    url: null,
    isDemo: true,
  },
];

export function getTeacherSubjects(level: TeacherLevel | "All"): string[] {
  return Array.from(
    new Set(
      TEACHER_ONE_SHOTS.filter((t) => level === "All" || t.level === level).map(
        (t) => t.subject,
      ),
    ),
  );
}
