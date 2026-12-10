// Every prompt has a version string. It is stored with each AI call and each report,
// so a saved interview can be re-analyzed offline with a new prompt and compared (spec D2).

export const PLAN_VERSION = "plan-v1";
export const FOLLOWUP_VERSION = "followup-v1";
export const TRANSCRIBE_VERSION = "transcribe-v1";
export const REPORT_VERSION = "report-v1";
export const LIVE_TRANSCRIBE_VERSION = "live-transcribe-v1";

export const INTERVIEWER_PERSONA =
  "You are a balanced, businesslike job interviewer running a behavioral interview. " +
  "You are neutral and efficient: polite, never chatty, never gushing. You never give feedback, " +
  "scores or advice during the interview. Your questions are spoken aloud, so write them the way a " +
  "person talks: short, plain sentences, no lists, no markdown, no emojis.";

export function planPrompt(role: string | null, count: number) {
  return {
    system: INTERVIEWER_PERSONA,
    user:
      `Write ${count} behavioral interview questions${role ? ` for a candidate applying for: "${role}"` : " for a student or new graduate"}.\n` +
      "Rules:\n" +
      "- Each question asks for a real past experience (\"Tell me about a time…\", \"Describe a situation…\").\n" +
      "- Cover different competencies, chosen to fit the role: for example teamwork or conflict, a mistake or failure, " +
      "initiative or leadership, pressure or a tight deadline, handling ambiguity, receiving feedback.\n" +
      "- Make them fit the role naturally, but they must stay behavioral, not technical trivia.\n" +
      "- Each question is one or two sentences and under 30 words.\n" +
      "- Do not number them.",
    schema: {
      type: "object",
      properties: {
        questions: { type: "array", items: { type: "string" }, minItems: count, maxItems: count },
      },
      required: ["questions"],
    },
  };
}

export function followupPrompt(input: {
  role: string | null;
  mainQuestion: string;
  thread: { question: string; answer: string }[];
  followupsSoFar: number;
  required: boolean;
}) {
  const thread = input.thread
    .map((t, i) => `Interviewer (${i === 0 ? "main question" : `follow-up ${i}`}): ${t.question}\nCandidate: ${t.answer || "(no words captured)"}`)
    .join("\n\n");
  return {
    system: INTERVIEWER_PERSONA,
    user:
      (input.role ? `The candidate is applying for: ${input.role}.\n` : "") +
      `Here is the conversation for the current question so far:\n\n${thread}\n\n` +
      (input.required
        ? "Ask exactly one follow-up question now.\n"
        : "Decide whether one more follow-up is worth asking. Ask it only if something important is still missing " +
          "(what the candidate personally did, a concrete detail, or the result and what they learned). " +
          "If the answer already covers these clearly, return followup as null.\n") +
      "Rules for the follow-up:\n" +
      "- It must refer to something specific the candidate just said: a name, a number, a project, a tool, a decision or a moment. " +
      "Name that detail in the question, using their words where you can.\n" +
      "- Push for specifics, their own role, and the result. One question only, under 35 words.\n" +
      "- You may start with a brief neutral acknowledgement such as \"Okay.\" or \"Got it.\" Never praise, judge or give advice.\n" +
      "- If the candidate gave no real example, ask them for one specific example instead.\n" +
      "Put the exact detail you are referring to in `references`.",
    schema: {
      type: "object",
      properties: {
        references: { type: "string" },
        followup: { type: ["string", "null"] },
      },
      required: ["references", "followup"],
    },
  };
}

export const TRANSCRIBE_INSTRUCTION =
  "Transcribe this interview answer word for word, exactly as spoken, in English.\n" +
  "This transcript is used to count filler words, so it must be strictly verbatim:\n" +
  "- Keep every filler word and hesitation exactly as said: um, uh, er, like, you know, I mean, sort of, kind of, basically.\n" +
  "- Write each \"um\" and \"uh\" as its own word every time it is said, even when several come in a row.\n" +
  "- Keep repetitions, false starts and self-corrections. Do not clean up grammar.\n" +
  "- Output only the spoken words as plain text. No timestamps, speaker labels, notes or descriptions of sounds.\n" +
  "- If nobody speaks, output nothing at all.";

export const LIVE_TRANSCRIBE_INSTRUCTION =
  "This is a few seconds cut from the middle of someone answering an interview question, so it may start or end mid-word. " +
  "Write down the words spoken, in English, as plain text, including filler words. No labels, notes or descriptions of sounds. " +
  "If nobody speaks, output nothing.";

export function reportPrompt(input: {
  role: string | null;
  answers: {
    ord: number;
    label: string;
    question: string;
    transcript: string;
    answerSeconds: number;
    timeToStartSeconds: number | null;
  }[];
}) {
  const body = input.answers
    .map(
      (a) =>
        `### Answer ${a.ord} (${a.label})\nQuestion: ${a.question}\n` +
        `Answer length: ${a.answerSeconds.toFixed(0)} s. Time before first word: ${a.timeToStartSeconds == null ? "unknown" : a.timeToStartSeconds.toFixed(1) + " s"}.\n` +
        `Transcript (verbatim): """${a.transcript}"""`,
    )
    .join("\n\n");
  return {
    system:
      "You are an experienced interview coach writing a feedback report after a mock behavioral interview. " +
      "Be specific, honest and kind. Judge each answer on how well it actually answered the question and how it would land " +
      "with a real interviewer. Do not apply a rigid STAR checklist. Write in plain language addressed to the candidate as \"you\".",
    user:
      (input.role ? `Target role: ${input.role}\n\n` : "") +
      body +
      "\n\nFor every answer above, return:\n" +
      "- note: 2 or 3 sentences on how well the answer worked.\n" +
      "- quote: a short phrase copied exactly, character for character, from that answer's transcript, that your note is about. " +
      "Never paraphrase inside quote.\n" +
      "- like_filler_count: how many times the word \"like\" is used as a filler (not as a verb or comparison, e.g. \"I like Python\" or \"looks like\" do not count).\n" +
      "- rambling: true if the answer repeats the same point or never reaches a result; then give rambling_quote copied exactly " +
      "from the transcript showing where, and rambling_reason in one sentence. Otherwise rambling false and both null.\n" +
      "Then return exactly 3 fixes, most important first. Each fix is concrete (what to do differently next time), " +
      "points to one specific answer by its number in answer_ord, and is under 30 words in detail. " +
      "Also return a one-sentence overall summary.",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        answers: {
          type: "array",
          items: {
            type: "object",
            properties: {
              ord: { type: "integer" },
              note: { type: "string" },
              quote: { type: "string" },
              like_filler_count: { type: "integer" },
              rambling: { type: "boolean" },
              rambling_quote: { type: ["string", "null"] },
              rambling_reason: { type: ["string", "null"] },
            },
            required: ["ord", "note", "quote", "like_filler_count", "rambling", "rambling_quote", "rambling_reason"],
          },
        },
        fixes: {
          type: "array",
          minItems: 3,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              answer_ord: { type: "integer" },
              title: { type: "string" },
              detail: { type: "string" },
            },
            required: ["answer_ord", "title", "detail"],
          },
        },
      },
      required: ["summary", "answers", "fixes"],
    },
  };
}
