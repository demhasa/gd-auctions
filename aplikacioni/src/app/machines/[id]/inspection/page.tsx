import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { browseBlock } from "@/lib/access";
import { getI18n } from "@/lib/i18n";
import { getMachineDetail } from "@/lib/services/machine-detail";
import { InspectionReport } from "@/components/machine-sections";
import { Card, Container, EmptyState, PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.inspection.title };
}

export default async function InspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  if (await browseBlock(session)) redirect(`/login?next=/machines/${id}/inspection`);
  const d = await getMachineDetail(id, session);
  if (!d) notFound();
  return (
    <Container className="max-w-4xl py-8 sm:py-10">
      <Link href={`/machines/${id}`} className="mb-3 inline-flex items-center gap-1 text-[13px] text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4" /> {d.machine.title}
      </Link>
      <PageHeader eyebrow={`${d.machine.manufacturer} ${d.machine.model} · ${d.machine.year}`} title={t.inspection.title} />
      {!d.inspection ? (
        <EmptyState icon={ClipboardCheck} title={t.inspection.noReport} />
      ) : (
        <Card className="p-5 sm:p-7">
          <InspectionReport inspection={d.inspection} t={t} locale={locale} />
          {d.inspection.photos.length > 0 && (
            <div className="mt-8">
              <p className="mb-3 font-semibold text-ink-950">{t.inspection.photos}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {d.inspection.photos.map((p) => (
                  <figure key={p.id} className="overflow-hidden rounded-lg border border-ink-150">
                    <div className="relative aspect-[4/3]"><Image src={p.url} alt={p.caption ?? ""} fill sizes="300px" className="object-cover" /></div>
                    {p.caption && <figcaption className="px-2 py-1.5 text-[12px] text-ink-600">{p.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
      <p className="mt-5 text-[13px] text-ink-500">{t.trust.sellerResponsibility}</p>
    </Container>
  );
}
