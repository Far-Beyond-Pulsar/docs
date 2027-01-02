import DocPage, { docMetadata } from "@/components/DocPage";
import { docStaticParams } from "../../route-params";

export async function generateStaticParams() {
  return docStaticParams(false);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return docMetadata(slug);
}

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} />;
}
