import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export type InsightMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  minutes: number;
};

export type Insight = InsightMeta & { content: string };

const contentDir = path.join(process.cwd(), "content", "insights");

function minutesFor(content: string): number {
  const words = content.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 220));
}

export function getInsights(): Insight[] {
  if (!fs.existsSync(contentDir)) return [];
  return fs
    .readdirSync(contentDir)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => {
      const slug = file.replace(/\.mdx$/, "");
      const raw = fs.readFileSync(path.join(contentDir, file), "utf8");
      const parsed = matter(raw);
      const title = String(parsed.data.title ?? slug);
      const description = String(parsed.data.description ?? "");
      const date = String(parsed.data.date ?? "");
      return {
        slug,
        title,
        description,
        date,
        minutes: minutesFor(parsed.content),
        content: parsed.content,
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getInsight(slug: string): Insight | undefined {
  return getInsights().find((insight) => insight.slug === slug);
}

export function formatInsightDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
