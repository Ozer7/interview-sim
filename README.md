# Interview Simulator

Practice a behavioral interview by voice, then get specific feedback. Built for MCON 368 from the
*AI Interview Simulator — v1 Spec* (Dec 8, 2026), based on the MVP spec by Ari Gross and Avi Maltz.

**Live site:** https://interview.bluebid.online (forwards to https://interview-sim-1f6b.onrender.com)

## What it does

1. **Sign in with Google.** First-time users accept the recording notice.
2. **Set up:** optional target role, Short (3 questions) or Standard (5), microphone check.
3. **Interview by voice:** the interviewer speaks each question. You answer out loud and click
   **Done answering**. Pausing never ends your turn. It then asks 1–2 follow-ups about something
   specific you said.
4. **Report:** the top 3 fixes, then a note with a quote for every answer, plus four measures:
   filler words, answer length, rambling and time to start.
5. **History:** every interview is saved with audio, transcript and report.
6. **Team view** (team and instructor accounts only): every interview, including failed and deleted
   ones, AI call logs, summary numbers and a JSON export.

## Stack

| Part | Choice | Why |
|---|---|---|
| App | Next.js 16 (App Router, TypeScript) on Vercel | Pages and the JSON API live in one project |
| Sign-in, database, audio storage | Supabase (Google OAuth, Postgres, private bucket) | Free tier; RLS keeps the tables closed |
| AI | Google Gemini (`gemini-3.5-flash-lite` by default, falls back to newer Flash models) | Free tier. Question planning, follow-ups, verbatim transcription, report. Team view's "AI cost" is an estimate at Flash-Lite paid prices; the real cost is $0 |
| Voice out | Browser speech synthesis | The interviewer starts speaking right away (spec I4) |
| Live transcript | Browser speech recognition | Shown live; the saved transcript comes from Gemini |

### How a turn works

1. The question finishes playing, then recording and live recognition start. Recognition restarts
   itself after silences, so a pause never ends the turn.
2. Voice-activity detection timestamps your first word (gives *time to start* and *answer length*).
3. **Done answering** sends the live transcript and timings to `POST /api/interviews/:id/turns`, which
   saves the turn and asks Gemini for a follow-up. In parallel, the audio is converted to 16 kHz WAV in
   the browser and uploaded straight to private storage through a one-time signed URL.
4. After the upload, `audio-done` links the file and transcribes it **verbatim** in the background
   (keeps every "um"). The report uses these verbatim transcripts.

### Security (spec P1–P5)

* No key is ever sent to the browser. Google sign-in starts and finishes on the server, and all data goes
  through API routes that check ownership. Nothing in the code has a `NEXT_PUBLIC_` prefix.
* Every table has Row Level Security on with **no policies**, so the anon key can read nothing.
* Audio is in a private bucket and is streamed only by `/api/audio/:turnId` to the owner, the team
  or the instructor. Anyone else gets a 404, the same as for a missing interview.
* `.env.local` is git-ignored. Search the repo: no keys.

## Set up your own copy

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it.
3. Add the team and instructor emails (spec A6). You can change these at any time, with no code change:
   ```sql
   insert into staff (email, role) values
     ('you@gmail.com', 'team'),
     ('instructor@school.edu', 'instructor')
   on conflict (email) do update set role = excluded.role;
   ```
4. **Project Settings → API:** copy the Project URL, the `anon` key and the `service_role` key.

### 2. Google sign-in
1. In [Google Cloud Console](https://console.cloud.google.com) go to **APIs & Services → Credentials →
   Create credentials → OAuth client ID** (Web application). If asked, set up the consent screen first
   (External, app name "Interview Simulator").
2. **Authorized redirect URI:** `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. In Supabase go to **Authentication → Sign In / Providers → Google**, enable it, and paste the Client ID
   and Secret.
4. In Supabase go to **Authentication → URL Configuration**:
   * Site URL: `https://interview.bluebid.online`
   * Redirect URLs: `https://interview.bluebid.online/auth/callback`,
     `http://localhost:3000/auth/callback`, and `https://*.vercel.app/auth/callback`

### 3. Environment
Copy `.env.example` to `.env.local` and fill it in. Add the same variables in Vercel under
**Project → Settings → Environment Variables**.

### 4. Run
```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build check
```

### 5. Deploy
Push to GitHub, import the repo in Vercel, add the environment variables, and deploy. For the
subdomain, add `interview.bluebid.online` in Vercel under **Settings → Domains**, then add the CNAME record
Vercel shows you at GoDaddy (`interview` → `cname.vercel-dns.com`).

## API (every feature is testable without the UI)

All routes need a signed-in session cookie. They return JSON with `{error, message}` on failure.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/me` | Role, notice status, daily cap (`remaining`, `resetsAt`) |
| POST | `/api/notice` | Accept the recording notice |
| POST | `/api/interviews` | `{targetRole?, length: 3\|5}` → start; returns `429` at the cap |
| GET | `/api/interviews` | Your History |
| GET | `/api/interviews/:id` | Interview, turns, report, rating (plus AI logs for staff) |
| DELETE | `/api/interviews/:id` | Remove from your History (soft delete) |
| POST | `/api/interviews/:id/upload-url` | `{ord}` → one-time signed upload URL for that answer's WAV |
| POST | `/api/interviews/:id/turns` | Save an answer, get the next question, or `422 empty_answer` |
| POST | `/api/interviews/:id/audio-done` | Link uploaded audio; background verbatim transcription |
| POST | `/api/interviews/:id/end` | `{reason: "completed" \| "ended_early"}` |
| POST | `/api/interviews/:id/fail` | Save as failed after a second AI error |
| GET/POST | `/api/interviews/:id/report` | Read / generate / retry the report |
| POST | `/api/interviews/:id/rating` | `{score: 1–5, comment?}` |
| GET | `/api/audio/:turnId` | Stream answer audio (owner and staff only, Range supported) |
| GET | `/api/team/summary`, `/api/team/interviews`, `/api/team/export` | Team only |

## Re-running the analyzer offline (spec D2)

`Team view → Export interviews` downloads JSON with every interview's questions, verbatim transcripts,
timings, report, prompt versions and AI call logs (no audio). That file is all the analyzer needs.

1. Edit `reportPrompt` in `lib/prompts.ts` and bump `REPORT_VERSION`.
2. Run `npm run rerun-reports -- interview-simulator-export-<date>.json` (options: `--limit 5`, `--id <interview id>`, `--model <name>`). It needs `GEMINI_API_KEY` in `.env.local`.
3. For each interview it prints the old and new summary, rambling flags and top 3 fixes side by side, and saves both full reports to `rerun-results-<time>.json`.

The four measures are recomputed with the same code the site uses (`lib/measures.ts`), so only the AI's part changes.

## Acceptance checks → where they're handled

| # | Check | Where |
|---|---|---|
| 1 | Signed-out Setup/History → sign-in | `proxy.ts` |
| 2 | New account must accept the notice | `lib/auth.ts` `requirePageProfile`, `app/notice` |
| 3 | 15 s silence doesn't end the turn | Recognition auto-restart in `InterviewClient.tsx` |
| 4 | Follow-up refers to a name or number | `followupPrompt` in `lib/prompts.ts` |
| 5 | Report within 60 s, quote per answer, 4 measures, exactly 3 fixes | `generateReport` in `lib/interviews.ts` (quotes are checked against the transcript) |
| 6 | 5 "um" → count 4–6 | Verbatim transcription plus regex count in `lib/measures.ts` |
| 7 | End after one answer → report | `endAfter` turn flag, `/end` |
| 8 | History shows the same transcript, audio and report | Stored report, `/api/audio` |
| 9 | 4th interview → disabled with reset time | `capStatus` + Setup |
| 10 | Another user's address → nothing | `getInterviewFor` → 404 |
| 11 | Team view, logs, export | `app/(app)/team`, `/api/team/export` |
| 12 | Blocked mic → instructions, no start | Setup mic check, `micHelp` |
| 13 | Delete → gone for the user, marked in Team view | Soft delete |
| 14 | No keys in source or repo | Server-only env, `.gitignore` |
