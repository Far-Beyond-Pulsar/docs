import Footer from "@/components/Footer";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div id="top" />
      <main className="grow w-full">{children}</main>
      <Footer />
    </>
  );
}
