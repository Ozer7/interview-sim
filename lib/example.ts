// A made-up interview shown on /example, so first-time visitors can see a full report
// before signing in. Measures are computed by the same code as real reports.
import { buildMeasures } from "@/lib/measures";

type Ex = { q: string; main: number; fu: number; a: string; secs: number; start: number; like: number; ramble?: string; note: string; quote: string };

const EX: Ex[] = [
  { q: "Tell me about a time you had a disagreement with a teammate. How did you handle it?", main: 0, fu: 0, secs: 74, start: 3.1, like: 1,
    a: "So in my software engineering class we had a group project, um, a study planner app, and my teammate Priya wanted to build everything in React Native while I thought we should, um, just do a web app first because we only had five weeks. We kind of went back and forth for a few days. I suggested we each list what the app had to do by the demo and see which option got there faster. Once we wrote it down it was pretty clear the web app was safer, so we went with that and she took the lead on the front end.",
    note: "A clear, relevant story with a real conflict and a concrete way you resolved it. It would land better if you finished with the outcome: did the web app actually ship on time?",
    quote: "I suggested we each list what the app had to do by the demo" },
  { q: "You mentioned you had five weeks. Did you make the demo, and what did Priya think afterwards?", main: 0, fu: 1, secs: 31, start: 2.4, like: 0,
    a: "Yeah, we finished a week early actually, and we used that week to add notifications. Priya said afterwards she was glad we didn't start with mobile, and we ended up building the mobile version together over the summer.",
    note: "Strong follow-up answer: a specific result (a week early) and a positive outcome for the relationship. This is the ending your first answer needed.",
    quote: "we finished a week early actually" },
  { q: "Describe a time you made a mistake at work or school. What happened?", main: 1, fu: 0, secs: 128, start: 12.6, like: 3, ramble: "and like I said the data was, um, it was kind of wrong, like the numbers were off",
    a: "Um, so, at my internship last summer I was, um, like, in charge of a weekly report. And basically one week I, um, pulled the wrong date range so the numbers were off. And, um, my manager, she, she noticed in the meeting. And like I said the data was, um, it was kind of wrong, like the numbers were off, and I felt really bad about it. So, uh, I went back and, um, I fixed the query and I sent the right version, and then I kind of, um, I made a checklist, like a list of things to check before sending. And, um, yeah, I mean it was a good learning experience, I guess, and basically I didn't make that mistake again.",
    note: "You own the mistake and describe a sensible fix, which is what interviewers look for. But the answer circles back to the same point and is crowded with fillers, which makes it sound less confident than the story deserves.",
    quote: "I made a checklist, like a list of things to check before sending" },
  { q: "What was on that checklist, and did your manager change anything after that?", main: 1, fu: 1, secs: 22, start: 4.0, like: 0,
    a: "Three things: the date range, the row count compared to last week, and one spot check against the dashboard. My manager liked it and asked me to add it to the team wiki.",
    note: "Concise and specific: three concrete checks and evidence that others adopted them. A slightly fuller answer would let this strong result breathe.",
    quote: "asked me to add it to the team wiki" },
  { q: "Tell me about a time you took the lead on something without being asked.", main: 2, fu: 0, secs: 66, start: 5.2, like: 0,
    a: "In our robotics club, the sign-up process for new members was a mess. People filled out a paper form and half of them never got an email back. Nobody was in charge of it, so I built a simple Google Form that sent an automatic welcome email and added people to our group chat. That semester sign-ups went from about fifteen to forty, and the club president asked me to run onboarding the next year.",
    note: "Excellent: a clear problem, your personal initiative, and a measurable result (15 to 40 sign-ups). This is the model for your other answers.",
    quote: "sign-ups went from about fifteen to forty" },
  { q: "How did you get the other members to start using the new form instead of the paper one?", main: 2, fu: 1, secs: 40, start: 3.5, like: 0,
    a: "I asked the president if I could take two minutes at the next meeting to show it, and I put a QR code on the club's table at the activities fair. After the first week nobody asked for the paper form anymore.",
    note: "Good detail on how you drove adoption, with a simple, believable result.",
    quote: "I put a QR code on the club's table at the activities fair" },
];

export function exampleData() {
  const started = "2026-12-08T19:30:00.000Z";
  const turns = EX.map((e, i) => ({
    id: `ex${i}`, ord: i, main_index: e.main, followup_index: e.fu, question_text: e.q,
    live_transcript: e.a, answer_transcript: e.a, audio_url: null,
    time_to_start_ms: Math.round(e.start * 1000), answer_length_ms: e.secs * 1000, auto_ended: false,
  }));
  const answers = EX.map((e, i) => ({
    ord: i + 1, turnId: `ex${i}`,
    label: e.fu === 0 ? `Question ${e.main + 1}` : `Question ${e.main + 1} · follow-up ${e.fu}`,
    question: e.q, note: e.note, quote: e.quote,
    measures: buildMeasures({
      transcript: e.a, answerLengthMs: e.secs * 1000, timeToStartMs: Math.round(e.start * 1000), likeCount: e.like,
      rambling: !!e.ramble, ramblingQuote: e.ramble ?? null, ramblingReason: e.ramble ? "Repeats that the numbers were wrong instead of moving to what you did." : null,
    }),
  }));
  const report = {
    status: "ready" as const,
    summary: "You pick strong, relevant stories and your best answer has a measurable result. Your weakest moments come from fillers and missing endings.",
    answers,
    fixes: [
      { answer_ord: 3, title: "Cut the fillers when you're nervous", detail: "Answer 3 had 17 fillers in about two minutes (8 per minute). Pause silently instead of saying \"um\" or \"like\"." },
      { answer_ord: 1, title: "Always say how it ended", detail: "Answer 1 stopped at the decision. Add one sentence with the result, like you did in answer 2." },
      { answer_ord: 3, title: "Start sooner and keep it to two minutes", detail: "You waited 12 seconds to start answer 3 and ran past 2 minutes. Open with the situation in one sentence." },
    ],
    totals: { answers: answers.length, fillers: answers.reduce((s, a) => s + a.measures.fillers.total, 0), avgAnswerSec: Math.round(EX.reduce((s, e) => s + e.secs, 0) / EX.length), longStarts: answers.filter((a) => a.measures.timeToStart.flagged).length },
    prompt_version: "example", error: null, started_at: started, finished_at: started,
  };
  const interview = { id: "example", target_role: "Software engineering intern", length: 3, status: "completed", started_at: started, ended_at: started, deleted_by_user: false, failure_reason: null };
  return { interview, turns, report };
}
