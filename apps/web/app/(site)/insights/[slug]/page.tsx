import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MdxContent } from "@/components/mdx-content";
import { formatInsightDate, getInsight, getInsights } from "@/lib/insights";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return getInsights().map((insight) => ({ slug: insight.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const insight = getInsight(slug);
  if (!insight) return {};
  return {
    title: insight.title,
    description: insight.description,
    alternates: { canonical: `/insights/${insight.slug}` },
    openGraph: { type: "article", title: insight.title, description: insight.description },
  };
}

export default async function InsightPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const insight = getInsight(slug);
  if (!insight) notFound();

  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-14">
      <p className="text-sm font-semibold tracking-[0.16em] text-clay uppercase">Insights</p>
      <h1 className="mt-3 font-serif text-4xl leading-tight text-midnight md:text-5xl">{insight.title}</h1>
      <p className="mt-4 text-sm text-muted">
        {formatInsightDate(insight.date)} · {insight.minutes} min read
      </p>
      <p className="mt-6 text-lg leading-relaxed text-muted">{insight.description}</p>
      <MdxContent source={insight.content} />
      <p className="mt-10">
        <Link href="/insights" className="text-sm font-semibold text-clay underline underline-offset-4">
          All insights
        </Link>
      </p>
    </article>
  );
}
