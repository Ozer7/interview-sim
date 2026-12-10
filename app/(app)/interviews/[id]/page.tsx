import { notFound, redirect } from "next/navigation";
import { HttpError, requirePageProfile } from "@/lib/auth";
import { getInterviewFor } from "@/lib/interviews";
import { loadDetail } from "@/lib/detail";
import InterviewDetail from "@/components/InterviewDetail";

export const metadata = { title: "Interview report" };

export default async function InterviewDetailPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ fresh?: string }> }) {
  const { id } = await params;
  const { fresh } = await searchParams;
  const profile = await requirePageProfile(`/interviews/${id}`);
  let iv;
  try {
    iv = await getInterviewFor(profile, id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const isOwner = iv.owner_id === profile.id;
  if (!isOwner) redirect(`/team/interviews/${id}`); // staff looking at someone else's
  if (iv.status === "in_progress") redirect(`/interview/${id}`);
  const d = await loadDetail(iv, { withPrevious: true });
  return (
    <main className="main narrow">
      <InterviewDetail {...d} isOwner fresh={fresh === "1"} backHref="/history" backLabel="History" />
    </main>
  );
}
