# Problems found in the "AI Interview Simulator — v1 Spec"

**Author:** Oriel · MCON 368 · Dec 2026
**Spec reviewed:** *AI Interview Simulator — v1 Spec* (Dec 8, 2026), including its screen mock-ups and acceptance checks.

These are the parts of the spec that contradict each other, can't be built or tested as written,
rest on wrong assumptions about the technology, or read like artifacts of how an AI writes specs
(confident numbers with no basis, neat symmetry that falls apart when applied). For each one I note
what I did about it in my build.

---

## 1. Direct contradictions

### 1.1 "A turn ends only when the user clicks Done answering" vs. "the turn ends at 3:00"
- **I2:** "A turn ends **only** when the user clicks Done answering."
- **I6:** "An answer may run 3 minutes … the turn ends at 3:00."

Both can't be true. The interview mock-up even prints both promises next to each other ("Pausing never ends your turn. An answer can run 3 minutes.").
**What I did:** I read I2 as "silence never ends a turn" and kept the 3:00 hard stop, with the 2:30 warning. The report marks answers that hit the limit.

### 1.2 "Flagged when over 2 minutes" vs. "warned at 2:30, cut at 3:00"
The answer-length measure flags anything **over 2 minutes** as too long. But the interview allows 3 minutes and only warns at **2:30**. Between 2:00 and 2:30 the product silently lets you do something it will later tell you was wrong. The thresholds were clearly set separately and never checked against each other.

### 1.3 "Recordings … are not shared" vs. "the team and the instructor can read and hear them"
**P4** says recordings and transcripts "go only to the AI services that process them" and "are not shared." **A4/T1** say the team and the instructor can listen to every recording and read every transcript, and **T2** exports them all to a file. Showing recordings to people and exporting them is sharing.
**What I did:** The notice and the privacy page say plainly who sees what.

### 1.4 "Delete" that doesn't delete
**H3:** "The user can delete an interview … nothing is erased." Calling an action *Delete* when it erases nothing is misleading, even with the disclosure in the notice. It is the label most likely to make a real user think their data is gone.
**What I did:** I kept the spec's word but put "The team keeps its copy" next to every Delete button and in the confirmation dialog.

### 1.5 The supported-browser list vs. the course's grading criteria
The spec says only "Chrome, Edge and Safari **on a laptop or desktop**" are supported. The assignment's ranking criteria include "**Works everywhere:** usable on a phone as well as a laptop."
**What I did:** Phones aren't blocked. Setup shows a warning on phones, and History and reports are built for phones too.

### 1.6 "Exactly 3 fixes, each pointing to a specific answer" vs. "end after one answer"
Check 7 ends the interview after **one** answer, and check 5 requires **exactly 3** fixes each tied to a specific answer. With one answer, all three "top fixes" must point to answer 1. That reduces "top 3" to three comments on one answer. The fixed number 3 is decorative, not driven by the content.

### 1.7 "Export without audio" vs. "rerun the analyzer offline"
**D2** says a saved interview is enough to rerun the analyzer offline. **T2** exports interviews **without audio**. Anything the analyzer gets from audio (the verbatim transcript, filler words the speech recognizer dropped, the pause timings if you want to recompute them) can't be rerun from the export. It can only be rerun from the stored transcript, so a change to transcription can never be evaluated offline.
**What I did:** The export includes the verbatim transcripts, the timings and the prompt version used for every AI call, so the *report* step can be rerun. I note that the transcription step can't.

---

## 2. Requirements that are implausible or can't be tested reliably

### 2.1 "Say 'um' five times; the count must be 4, 5 or 6" (check 6)
A **counting** requirement with a **±1 tolerance** is a strange thing to write. Counting words in a transcript is exact. The tolerance quietly admits the real problem, which the spec never states: **most speech-to-text systems remove "um" and "uh" on purpose.** The browser's built-in recognition (Chrome, Safari) usually drops them, so a filler-word feature built on it would count zero. The spec defines the measure as if a word-perfect transcript were free.
**What I did:** Each answer's audio is sent to a model with an instruction to transcribe verbatim, keeping every filler. The filler count is computed in code from that transcript.

### 2.2 "Rambling: the answer … never reaches a result. Flagged when the analyzer … quotes where."
You can't **quote where something is missing.** "Never reaches a result" is an absence; there is no sentence to quote. This is a typical AI-written rule: it sounds rigorous ("quotes where") but doesn't survive one example.
**What I did:** The analyzer quotes the passage where the answer goes in circles or trails off, plus a one-sentence reason.

### 2.3 "A follow-up refers to the name or number you mentioned" (check 4)
Follow-ups are generated by a language model, so this check is **non-deterministic**. The model may reasonably pick a different detail you said (also allowed by I3: "something specific"). The check can fail on a correct product and pass on a broken one depending on the run.
**What I did:** The follow-up prompt tells the model to name the detail it is referring to, prefer names and numbers, and log that detail. The team can see in the AI log which detail each follow-up used.

### 2.4 "1 or 2 follow-ups after **each** answer" (I3)
Taken literally, a follow-up is a question and its reply is an answer, so every follow-up answer would earn 1 or 2 more follow-ups, forever. The spec means "after each **main** question," but it never says so.
It also never says what "Short (3 questions)" means once follow-ups exist. With 1–2 follow-ups each, a "Short" interview is **6 to 9 answers**, and at up to 3 minutes each that's up to 27 minutes of talking. That isn't short.
**What I did:** Each main question gets 1 required follow-up and an optional 2nd. Setup says "about 10–15 minutes" for Short.

### 2.5 "The interviewer starts speaking within 5 seconds of Done answering" (I4)
This has to cover stopping the recording, getting the transcript, calling a language model for a follow-up that refers to "something specific the user said," and starting speech. A spec that also requires a verbatim AI transcription of the audio (needed for the filler count) can't do that transcription inside 5 seconds for a 3-minute answer. The requirement only works if the follow-up uses a quicker, rougher transcript, which the spec doesn't mention.
**What I did:** The follow-up uses the browser's live transcript right away. The verbatim transcription runs in the background after the next question is already playing.

### 2.6 "Short answers are flagged under 30 seconds," applied to follow-ups
Follow-up questions ("What was the result?") naturally get 10–20 second answers. Applying the same "under 30 seconds" flag to every answer means a well-handled follow-up gets flagged as a problem.

### 2.7 "More than 5 fillers per minute" on short answers
A rate is unstable on short samples. Two "um"s in a 20-second follow-up is 6 per minute, which is "flagged," although two "um"s is completely normal.
**What I did:** Rates are computed with a minimum window of 15 seconds, so very short answers don't produce wild numbers.

### 2.8 "Time to start: over 10 seconds is flagged"
The product's founding complaint (Problem section) is that AI voice modes "**cut you off when you pause to think**." Then the report penalizes thinking for more than 10 seconds. The number is arbitrary, and it pushes users toward the exact behavior (rushing to speak) the product says it fixes.

### 2.9 "Connection lost or tab closed → appears in History as ended early"
A server can't know a tab was closed. The browser may never get the chance to send a final message (crash, sleep, lost Wi-Fi). The spec states the outcome as if it were an event the system receives.
**What I did:** The browser sends a best-effort signal when the tab closes, and any interview with no activity for 15 minutes is marked ended early.

### 2.10 "Each account may start at most 3 interviews per **calendar day**"
Whose calendar? The users, the server (Vercel runs in UTC) and the class are in different time zones. "Shows when it resets" is impossible to implement correctly without picking one.
**What I did:** The day follows New York time, and the reset time is shown in the user's own local time.

### 2.11 Ended-early interviews burn the daily quota
Failed interviews don't count toward the cap, but "ended early" ones do. A user who reloads the page by accident, or whose browser crashes, loses one of only three daily interviews. The rule protects AI credits but punishes the most common accident.

---

## 3. Wrong assumptions about the technology

### 3.1 "Search the page source and the repository for keys: none found" (check 14)
Many standard setups (Supabase, Firebase, Google Maps) **require** a public client key in the browser by design; those keys are not secrets. A literal "search for keys" check would fail those products even though they are secure, and pass products that leak secrets under another name.
**What I did:** I avoided the issue entirely: sign-in runs on the server and the browser never receives any key, public or secret.

### 3.2 "Recordings go only to the AI services that process them" (P4) and browser speech recognition
Using the browser's built-in live transcript (implied by "live transcript" plus "Chrome, Edge and Safari") sends the user's audio to **Google's** (Chrome), **Microsoft's** (Edge) or **Apple's** servers, under the browser's terms, not the product's. The product can't promise anything about where that audio goes.
**What I did:** The notice and the privacy page name the browser's speech recognition as one of the services the audio goes to.

### 3.3 "Supported: current Safari"
Safari's speech recognition depends on Siri/dictation being enabled in macOS settings, so "supported" can't be guaranteed per browser.

### 3.4 "Microphone: Built-in" on the Setup mock-up
Browsers hide the microphone's name until the user grants permission, so the Setup screen can't show it up front. It only appears after the mic check starts.

---

## 4. Numbers and details that look invented

### 4.1 "Average AI cost: $0.38" per interview (Team-view mock-up)
For a 3–5 question interview using a current "flash"-class model, real cost is a few **cents** at most, and **$0** on the free tier. $0.38–$0.41 per interview is the kind of plausible-looking number an AI fills into a mock-up. The spec also never says how cost is measured (list price? actual bill? does browser speech count?).
**What I did:** Cost is estimated from the token counts each AI response reports, priced at configurable per-million-token rates, and labeled "estimated."

### 4.2 Team-view mock-up totals don't add up
Started **42**, Completed **35**, Failed **3**: 4 interviews are unaccounted for. Presumably they ended early, but the summary in T3 lists only started/completed/failed, so the main dashboard can't account for its own total.
**What I did:** The summary also shows "ended early" and "in progress."

### 4.3 The byline is "Someone"
The spec's author field reads "Someone," which reads like a template placeholder. It doesn't affect the build, but no one owns the document, so no one can answer questions about it.

---

## 5. Ambiguities I had to resolve

| Item | Ambiguity | My choice |
|---|---|---|
| Landing page (A1) | "Nothing beyond the landing page works signed out," but the six screens don't include a landing page | Added a public landing page plus three read-only info pages: "How it works", an example report with made-up answers, and Privacy. None of them uses the AI or shows anyone's data; everything else redirects to sign-in |
| Report when 0 answers | I7 promises a report for an early end, but there's nothing to report with 0 answers | Shows "No answers were recorded" instead of an empty or fake report ("never show a step that didn't happen") |
| Typed fallback (I2) | Voice-only, and "ask the user to repeat" if nothing is transcribed. A user whose speech isn't recognized is stuck forever, and it's an accessibility problem | Kept voice-only as specified. The repeat prompt also tells the user to check their microphone, and the help page has troubleshooting steps |
| Follow-up counting in "Question 2 of 3" | Mock-up doesn't say how follow-ups display | Shows "Question 2 of 3 · follow-up 1" |
| Who rates the report (F5) | Can team members rate other people's reports? | Only the interviewee can rate; Team view shows the rating |
