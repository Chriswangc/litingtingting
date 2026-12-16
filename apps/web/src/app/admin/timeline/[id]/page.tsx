"use client";

import { useParams } from "next/navigation";
import { TimelineAdminEditor } from "@/components/TimelineAdminEditor";

export default function EditTimelineEventPage() {
  const params = useParams<{ id: string }>();
  return <TimelineAdminEditor id={params.id} />;
}
