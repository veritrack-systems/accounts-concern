import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { formatInsightDate, getInsights } from "@/lib/insights";

export const metadata: Metadata = {
  title: "Insights",
  description: "Notes on VAT, year-end accounts and payroll for Ghanaian businesses.",
  alternates: { canonical: "/insights" },
};

export default function InsightsPage() {
  const insights = getInsights();
  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Clear guidance. Better perspective."
        lede="Practical notes on financial reporting, tax and payroll in Ghana, to help you understand the questions that matter to your business."
      />
      <div className="mx-auto w-full max-w-6xl px-5 py-14">
        <ul className="divide-y divide-midnight/10 border-y border-midnight/10">
          {insights.map((insight) => (
            <li key={insight.slug} className="py-8">
              <p className="text-sm text-muted">
                {formatInsightDate(insight.date)} · {insight.minutes} min read
              </p>
              <h2 className="mt-2 font-serif text-3xl text-midnight">
                <Link href={`/insights/${insight.slug}`} className="hover:text-clay">
                  {insight.title}
                </Link>
              </h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">{insight.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
