import { notFound, redirect } from "next/navigation";
import { requirePageProfile, HttpError } from "@/lib/auth";
import { getInterviewFor, getTurns } from "@/lib/interviews";
import InterviewClient from "./InterviewClient";

export const metadata = { title: "Interview" };

export default async function InterviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requirePageProfile(`/interview/${id}`);
  let iv;
  try {
    iv = await getInterviewFor(profile, id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  if (iv.owner_id !== profile.id) notFound();
  if (iv.status !== "in_progress") redirect(`/interviews/${id}`);
  if (!iv.questions?.length) redirect(`/interviews/${id}`);
  const turns = await getTurns(id);
  return (
    <main className="main">
      <InterviewClient
        id={id}
        questions={iv.questions}
        targetRole={iv.target_role}
        length={iv.length}
        answeredBefore={turns.length}
      />
    </main>
  );
}
