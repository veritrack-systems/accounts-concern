import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { industries } from "@/lib/industries";

export const metadata: Metadata = {
  title: "Industries",
  description: "How the practice approaches trading, professional services, hospitality, construction, associations and agriculture.",
  alternates: { canonical: "/industries" },
};

export default function IndustriesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Industries"
        title="The same filings, different pressure points."
        lede="GRA deadlines do not change by industry. The place a file usually breaks does. These are the points we look at first."
      />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-14">
        {industries.map((industry) => (
          <section key={industry.slug} id={industry.slug} className="rounded-2xl border border-midnight/10 bg-white p-6 md:p-8" aria-labelledby={`${industry.slug}-heading`}>
            <h2 id={`${industry.slug}-heading`} className="font-serif text-3xl text-midnight">
              {industry.title}
            </h2>
            <p className="mt-3 max-w-3xl text-lg leading-relaxed text-muted">{industry.summary}</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-base text-muted">
              {industry.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
