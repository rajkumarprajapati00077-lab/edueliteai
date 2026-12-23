import { useMemo, useState } from "react";
import { GraduationCap, PlayCircle, ExternalLink, Search, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { MobileNav } from "@/components/MobileNav";
import { PageTransition } from "@/components/PageTransition";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  TEACHER_LEVELS,
  TEACHER_ONE_SHOTS,
  getTeacherSubjects,
  type TeacherLevel,
  type TeacherOneShot,
} from "@/data/teachers";

type LevelFilter = TeacherLevel | "All";

const TeacherCard = ({ teacher }: { teacher: TeacherOneShot }) => (
  <div className="rounded-xl border bg-card p-4 shadow-sm transition-all hover:border-primary/40 hover:shadow">
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <GraduationCap className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{teacher.teacherName}</h3>
          {teacher.isDemo && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              DEMO
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{teacher.topic}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{teacher.level}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{teacher.subject}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{teacher.language}</span>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            Free one-shot
          </span>
        </div>
      </div>
    </div>
    <div className="mt-4">
      {teacher.url ? (
        <Button asChild className="w-full rounded-xl">
          <a href={teacher.url} target="_blank" rel="noopener noreferrer">
            <PlayCircle className="mr-2 h-4 w-4" />
            Watch free one-shot
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      ) : (
        <Button disabled variant="outline" className="w-full rounded-xl">
          <PlayCircle className="mr-2 h-4 w-4" />
          Link coming soon (demo)
        </Button>
      )}
    </div>
  </div>
);

const Teachers = () => {
  const [level, setLevel] = useState<LevelFilter>("All");
  const [subject, setSubject] = useState<string>("all");
  const [search, setSearch] = useState("");

  const subjects = useMemo(() => getTeacherSubjects(level), [level]);

  const filtered = TEACHER_ONE_SHOTS.filter((teacher) => {
    const haystack =
      `${teacher.teacherName} ${teacher.subject} ${teacher.topic}`.toLowerCase();
    return (
      (level === "All" || teacher.level === level) &&
      (subject === "all" || teacher.subject === subject) &&
      (!search || haystack.includes(search.toLowerCase()))
    );
  });

  const levelsToShow = TEACHER_LEVELS.filter(
    (l) => level === "All" || level === l,
  );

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
                <GraduationCap />
              </span>
              <div>
                <h1 className="font-display text-3xl">Teachers</h1>
                <p className="text-sm text-muted-foreground">
                  Official free one-shot lectures, subject-wise for CA Inter & Foundation.
                </p>
              </div>
            </div>

            {/* Demo notice — remove once real approved entries replace the slots */}
            <div className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
              <p className="font-medium">Demo layout</p>
              <p className="mt-1 text-muted-foreground">
                These are sample slots showing how the Teachers section will look. Real
                teacher one-shot links (official, free) will be added here after approval —
                no demo card links anywhere yet.
              </p>
            </div>

            {/* Level selector */}
            <div className="mt-6 flex flex-wrap gap-2">
              {(["All", ...TEACHER_LEVELS] as LevelFilter[]).map((l) => (
                <Button
                  key={l}
                  variant={level === l ? "default" : "outline"}
                  onClick={() => {
                    setLevel(l);
                    setSubject("all");
                  }}
                  className="rounded-xl"
                >
                  {l === "All" ? "All levels" : l}
                </Button>
              ))}
            </div>

            {/* Subject & search filters */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                <Select value={subject} onValueChange={setSubject}>
                  <SelectTrigger className="w-64 rounded-xl">
                    <SelectValue placeholder="All subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All subjects</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex min-w-56 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 sm:max-w-xs">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search teacher, subject or topic"
                  className="w-full bg-transparent py-2.5 text-sm outline-none"
                />
              </label>
            </div>

            {/* Grouped by level */}
            {filtered.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
                <GraduationCap className="mx-auto h-10 w-10 text-muted-foreground" />
                <h3 className="mt-3 font-semibold">No teachers match this filter</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try another level, subject or search.
                </p>
              </div>
            ) : (
              levelsToShow.map((l) => {
                const group = filtered.filter((teacher) => teacher.level === l);
                if (group.length === 0) return null;
                return (
                  <div key={l}>
                    <h2 className="mt-8 font-semibold text-lg">{l}</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {group.map((teacher) => (
                        <TeacherCard key={teacher.id} teacher={teacher} />
                      ))}
                    </div>
                  </div>
                );
              })
            )}

            {/* Note */}
            <div className="mt-8 rounded-xl border p-4 text-sm text-muted-foreground">
              <p>
                📌 Only official, genuinely free one-shot lectures from teachers' own
                public channels are listed here. Looking for full lecture sources?{" "}
                <Link to="/lectures" className="font-medium text-primary underline">
                  Open Free Lectures
                </Link>
                .
              </p>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
};

export default Teachers;
