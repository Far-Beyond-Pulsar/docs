import DocPage, { docMetadata } from "@/components/DocPage";

export async function generateMetadata() {
  return docMetadata(["engine-dev"]);
}

export default function Page() {
  return <DocPage slug={["engine-dev"]} />;
}
