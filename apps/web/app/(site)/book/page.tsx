import type { Metadata } from "next";
import { headers } from "next/headers";
import { BookingForm } from "@/components/booking-form";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { accraToday, latestBookingDate, bookingTopics } from "@/lib/schemas";

export const metadata: Metadata = {
  title: "Book a consultation",
  description: "Request a conversation about accounting, bookkeeping, tax, audit or business advisory.",
  alternates: { canonical: "/book" },
};

export default async function BookPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const nonce = (await headers()).get("x-nonce") ?? "";
  const minDate = accraToday();
  const maxDate = latestBookingDate(minDate);
  const { topic } = await searchParams;
  const initialTopic = bookingTopics.find(value => value === topic) ?? "";

  return (
    <>
      <PageHeader
        eyebrow="Consultation"
        title="Let’s take the next step, together."
        lede="Choose your preferred day and tell us whether you’d like to meet at the office or by video. We’ll reply by email to agree a time."
      />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <InfoNotice>
            Sending this form does not reserve the date. It asks the practice to propose a time in Africa/Accra.
          </InfoNotice>
          <BookingForm nonce={nonce} minDate={minDate} maxDate={maxDate} initialTopic={initialTopic} />
        </div>
        <aside className="lg:col-span-5">
          <h2 className="font-serif text-2xl text-midnight">Useful to mention</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
            <li>Company or sole proprietor, and the year-end</li>
            <li>Whether you are registered for VAT</li>
            <li>Any return that is already late</li>
            <li>Whether an auditor is already appointed</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
