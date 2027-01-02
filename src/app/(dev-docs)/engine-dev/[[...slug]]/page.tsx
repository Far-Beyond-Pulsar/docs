import DocPage, { docMetadata } from "@/components/DocPage";
import { docStaticParams } from "../../../route-params";

export async function generateStaticParams() {
  return docStaticParams(true);
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  return docMetadata(["engine-dev", ...slug]);
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  return <DocPage slug={["engine-dev", ...slug]} />;
}
