EduEliteAI
The AI Study Workspace for CA, CS & CMA Students
🌐 Live app: https://edueliteai.site.je
EduEliteAI is an AI-powered study workspace built for Indian CA, CS and CMA aspirants. One place to learn, practise and prepare — with an AI tutor, ICAI-style copy checker, paper predictor, planners, quizzes, notes, and a full RTP / MTP / PYQ papers library.
✨ Features
#
Feature
What it does
1
AI Tutor
Ask anything — explains in Hindi, answers in professional English
2
Copy Checker
Upload your written answers (PDF/image) — checked like ICAI checks copies
3
Paper Predictor AI
High-probability questions predicted from past-paper trends
4
Survival Planner
Day-by-day plan tuned to your attempt date
5
RTP · MTP · PYQ Library
2019–2026 papers with course / subject / attempt filters + answer keys
6
Free Lectures
Official free lectures + curated Telegram channels
7
AI Tools Hub
Quiz generator, chapter summaries, exam info, inter-linkage engine
8
Study Calendar
Targets, countdowns and daily goals
9
Notes Library
Upload PDFs, keep searchable notes
10
Syllabus Sheets
Track syllabus completion chapter-wise
11
Timed Quizzes
Auto-scored quizzes with performance tracking
12
Notes Hub
Search free and Pro PDFs, ebooks and short notes
14
Community
Telegram and WhatsApp doubt-solving links
15
Admin Panel
Gmail-gated users, subscriptions and resource management
16
Profile & Settings
Personalise your workspace
Core study tools are free with an account, and the papers library listing is free to browse — downloads through the platform are part of Pro. Study material belongs to its owners; official institute material is available from the institute free of charge.
🚀 Tech Stack
Frontend: React + Vite + Tailwind CSS
Backend: Supabase (Postgres, Auth with Google OAuth, Edge Functions)
AI: Google Gemini (primary) with fallback chain across 7 edge functions
Mobile: Capacitor config included
🛠️ Run locally
git clone https://github.com/rajkumarprajapati00077-lab/edueliteai.git
cd edueliteai
npm install
npm run dev
Environment variables: copy .env.example to .env and fill in your Supabase keys.
(Edge functions live in supabase/functions — deploy with the Supabase CLI.)
📄 Pages
/ — Landing page
/papers — RTP · MTP I · MTP II · PYQ library
/lectures — Free lectures
/notes-hub — Free and Pro resource catalog
/community — Telegram and WhatsApp community links
/admin — Gmail-gated admin dashboard
/info/* — About, contact, legal pages

## InfinityFree deployment

1. Create a free InfinityFree account and choose its free subdomain.
2. Put the Supabase URL and publishable key in `.env`, then run `npm install` and `npm run build`.
3. Open the generated `dist` folder and upload its contents to InfinityFree `htdocs` (not the `dist` folder itself).
4. Keep the included `.htaccess` in `htdocs`; it sends SPA routes such as `/notes-hub` and `/community` to `index.html`.
5. In Supabase, apply the SQL migrations in `supabase/migrations` before using Notes Hub or Admin.
6. Add the InfinityFree domain to Supabase Auth redirect URLs and Google OAuth authorized redirect URLs.

Subscriptions are paid by UPI on the Pro page; the student submits the UTR and the admin verifies it manually before activating Pro. The charge is for EduEliteAI's services, AI tools and organised access (including downloads through the platform), not for study material itself. InfinityFree's free subdomain is the free-domain option; a custom domain requires DNS configuration.
📬 Contact
axoflyr@proton.me

Built for independent CA, CS & CMA preparation. Independent references, not endorsements.