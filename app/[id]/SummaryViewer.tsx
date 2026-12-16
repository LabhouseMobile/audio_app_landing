"use client";

import MarkdownDisplay from "@/app/components/markdown-display";
import type {
  ClientSummary,
  ClientSummaryCustomization,
} from "@/app/lib/shared-recording/client-props";
import ActionItemView from "./ActionItem";

interface SummaryViewerProps {
  summary: ClientSummary;
  summaryCustomization?: ClientSummaryCustomization;
  shareId: string;
  speakers: Record<string, string>;
}

export default function SummaryViewer({
  summary,
  summaryCustomization,
  shareId,
  speakers,
}: SummaryViewerProps) {
  const actionItemsEnabled =
    summaryCustomization?.enabledSections?.actionItems !== false;
  const actionItems = actionItemsEnabled ? (summary.actionItems ?? []) : [];
  return (
    <>
      <div className="space-y-6 mt-6">
        {actionItems.map((item) => (
          <ActionItemView
            key={item.id}
            item={item}
            shareId={shareId}
            speakers={speakers}
          />
        ))}
      </div>
      <MarkdownDisplay content={summary.markdownText} containerClassName="" />
    </>
  );
}
