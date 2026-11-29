import { JobDetailView } from "@/components/jobs/JobDetailView";

export interface JobDetailPageProps {
  params: Promise<{
    jobId: string;
  }>;
}

export default async function JobDetailPage({ params }: JobDetailPageProps) {
  const { jobId } = await params;
  return <JobDetailView jobId={jobId} />;
}
