import Link from "next/link";
import { BadgeCheck, ClipboardCheck, Download, FileText, Lock, ShieldQuestion, UserRound } from "lucide-react";
import type { AttributeDefinition } from "@/lib/db/schema";
import type { Dict } from "@/lib/i18n";
import { formatDate, formatNumber } from "@/lib/time";
import { Badge, cn } from "./ui";

type Attr = { key: string; valueText: string | null; valueNumber: string | null; unit: string | null };

export function attributeValue(def: AttributeDefinition, attr: Attr | undefined, locale: "en" | "de"): string | null {
  if (!attr) return null;
  if (def.type === "number" && attr.valueNumber !== null) {
    return `${formatNumber(attr.valueNumber, locale, 2)}${def.unit ? ` ${def.unit}` : ""}`;
  }
  if (def.type === "select") {
    const opt = def.options?.find((o) => o.value === attr.valueText);
    return opt ? (locale === "de" ? opt.labelDe : opt.labelEn) : attr.valueText;
  }
  return attr.valueText;
}

export function SpecTable({
  rows,
  className,
}: {
  rows: { label: string; value: string | null | undefined }[];
  className?: string;
}) {
  const visible = rows.filter((r) => r.value !== null && r.value !== undefined && r.value !== "");
  return (
    <dl className={cn("grid sm:grid-cols-2 sm:gap-x-8", className)}>
      {visible.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-4 border-b border-ink-100 py-2.5 text-[14px]">
          <dt className="text-ink-500">{r.label}</dt>
          <dd className="num text-right font-medium text-ink-950">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const ratingTone: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  GOOD: "success",
  FAIR: "warning",
  POOR: "danger",
  DEFECTIVE: "danger",
  NOT_CHECKED: "neutral",
};

type Inspection = {
  source: string;
  inspectorName: string | null;
  inspectorOrganization: string | null;
  inspectorQualification: string | null;
  inspectionDate: string;
  overallRating: string;
  summary: string;
  hoursVerified: boolean | null;
  platformConfirmedAt: Date | null;
  pdfFileId: string | null;
  pdfAccessible: boolean;
  items: { section: string; rating: string; notes: string | null }[];
};

/** Always states WHO provided the report: seller, or an independent inspector (confirmed or not). */
export function InspectionSourceBanner({ inspection, t }: { inspection: Pick<Inspection, "source" | "platformConfirmedAt">; t: Dict }) {
  if (inspection.source === "SELLER") {
    return (
      <div className="flex gap-3 rounded-xl border border-ink-150 bg-ink-50 p-4">
        <UserRound className="mt-0.5 size-5 shrink-0 text-ink-500" />
        <div>
          <p className="font-semibold text-ink-950">{t.inspection.sourceSeller}</p>
          <p className="mt-0.5 text-[13px] text-ink-600">{t.inspection.sourceSellerHelp}</p>
        </div>
      </div>
    );
  }
  if (inspection.platformConfirmedAt) {
    return (
      <div className="flex gap-3 rounded-xl border border-info/20 bg-info-50 p-4">
        <BadgeCheck className="mt-0.5 size-5 shrink-0 text-info" />
        <div>
          <p className="font-semibold text-ink-950">{t.inspection.sourceIndependent}</p>
          <p className="mt-0.5 text-[13px] text-ink-600">{t.inspection.sourceIndependentHelp}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3 rounded-xl border border-warning/25 bg-warning-50 p-4">
      <ShieldQuestion className="mt-0.5 size-5 shrink-0 text-warning" />
      <div>
        <p className="font-semibold text-ink-950">{t.inspection.sourceIndependentUnconfirmed}</p>
        <p className="mt-0.5 text-[13px] text-ink-600">{t.inspection.sourceIndependentUnconfirmedHelp}</p>
      </div>
    </div>
  );
}

export function InspectionReport({
  inspection,
  t,
  locale,
  compact,
  fullHref,
}: {
  inspection: Inspection;
  t: Dict;
  locale: "en" | "de";
  compact?: boolean;
  fullHref?: string;
}) {
  const items = compact ? inspection.items.slice(0, 6) : inspection.items;
  return (
    <div className="space-y-5">
      <InspectionSourceBanner inspection={inspection} t={t} />
      <div className="grid gap-x-8 gap-y-2 text-[14px] sm:grid-cols-2">
        <div className="flex justify-between gap-4 border-b border-ink-100 py-2">
          <span className="text-ink-500">{t.inspection.inspectionDate}</span>
          <span className="font-medium">{formatDate(inspection.inspectionDate, locale)}</span>
        </div>
        <div className="flex justify-between gap-4 border-b border-ink-100 py-2">
          <span className="text-ink-500">{t.inspection.overall}</span>
          <Badge tone={ratingTone[inspection.overallRating]}>{t.inspection.ratings[inspection.overallRating as keyof typeof t.inspection.ratings]}</Badge>
        </div>
        {inspection.source === "INDEPENDENT" && (
          <>
            <div className="flex justify-between gap-4 border-b border-ink-100 py-2">
              <span className="text-ink-500">{t.inspection.inspector}</span>
              <span className="text-right font-medium">{inspection.inspectorName}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-ink-100 py-2">
              <span className="text-ink-500">{t.inspection.organization}</span>
              <span className="text-right font-medium">{inspection.inspectorOrganization}</span>
            </div>
            {inspection.inspectorQualification && !compact && (
              <div className="flex justify-between gap-4 border-b border-ink-100 py-2 sm:col-span-2">
                <span className="text-ink-500">{t.inspection.qualification}</span>
                <span className="text-right font-medium">{inspection.inspectorQualification}</span>
              </div>
            )}
          </>
        )}
        <div className="flex justify-between gap-4 border-b border-ink-100 py-2">
          <span className="text-ink-500">{t.inspection.hoursVerified}</span>
          <span className="font-medium">
            {inspection.hoursVerified === null ? t.common.unknown : inspection.hoursVerified ? t.common.yes : t.common.no}
          </span>
        </div>
      </div>
      {inspection.summary && (
        <div>
          <p className="text-[13px] font-semibold text-ink-800">{t.inspection.summary}</p>
          <p className="mt-1 text-[14px] leading-relaxed whitespace-pre-line text-ink-700">{inspection.summary}</p>
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.section} className="rounded-lg border border-ink-150 bg-white px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-medium text-ink-900">{t.inspection.sections[item.section as keyof typeof t.inspection.sections]}</span>
              <Badge tone={ratingTone[item.rating]}>{t.inspection.ratings[item.rating as keyof typeof t.inspection.ratings]}</Badge>
            </div>
            {item.notes && !compact && <p className="mt-1 text-[13px] text-ink-600">{item.notes}</p>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        {fullHref && (
          <Link href={fullHref} className="link inline-flex items-center gap-1.5 text-sm">
            <ClipboardCheck className="size-4" /> {t.inspection.viewFull}
          </Link>
        )}
        {inspection.pdfFileId &&
          (inspection.pdfAccessible ? (
            <a href={`/api/files/${inspection.pdfFileId}`} className="link inline-flex items-center gap-1.5 text-sm">
              <Download className="size-4" /> {t.inspection.downloadPdf}
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-ink-500">
              <Lock className="size-4" /> {t.inspection.pdf}
            </span>
          ))}
      </div>
    </div>
  );
}

export function DocumentList({
  documents,
  t,
}: {
  documents: { id: string; title: string; docType: string; visibility: string; fileId: string; size: number; accessible: boolean }[];
  t: Dict;
}) {
  if (documents.length === 0) return <p className="text-sm text-ink-500">{t.machine.noDocuments}</p>;
  const locked = documents.some((d) => !d.accessible);
  return (
    <div>
      <ul className="divide-y divide-ink-100">
        {documents.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink-50 ring-1 ring-ink-150">
              <FileText className="size-5 text-ink-500" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-ink-950">{d.title}</p>
              <p className="text-[12.5px] text-ink-500">
                {t.docTypes[d.docType as keyof typeof t.docTypes]} · {Math.max(1, Math.round(d.size / 1024))} KB ·{" "}
                {t.docVisibility[d.visibility as keyof typeof t.docVisibility]}
              </p>
            </div>
            {d.accessible ? (
              <a href={`/api/files/${d.fileId}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-200 px-3 text-[13px] font-medium text-ink-800 hover:border-ink-400">
                <Download className="size-4" /> PDF
              </a>
            ) : (
              <Lock className="size-4 text-ink-400" aria-label="locked" />
            )}
          </li>
        ))}
      </ul>
      {locked && <p className="mt-2 text-[13px] text-ink-500">{t.machine.docsLocked}</p>}
    </div>
  );
}
