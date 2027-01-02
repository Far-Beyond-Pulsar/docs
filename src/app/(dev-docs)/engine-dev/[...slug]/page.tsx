import DocPage, { docMetadata } from "@/components/DocPage";
import { getDocSlugs } from "@/utils/docs";

export async function generateStaticParams() {
  const slugs = await getDocSlugs();
  const params = [];
  for (const slug of slugs) {
    if (slug[0] !== "engine-dev") continue;
    const rest = slug.slice(1);
    if (!rest.length) continue;
    params.push({ slug: rest });
    if (rest[rest.length - 1] === "index" && rest.length > 1) {
      params.push({ slug: rest.slice(0, -1) });
    }
  }
  return params;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return docMetadata(["engine-dev", ...slug]);
}

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <DocPage slug={["engine-dev", ...slug]} />;
}
