import DocsSectionLayout from "@/components/DocsSectionLayout";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsSectionLayout dev={false}>{children}</DocsSectionLayout>;
}
