import "./globals.css";
import Header from "../components/Header";
import NoticeBanner from "../components/NoticeBanner";
import { DevModeProvider } from "../components/DevMode";
import { Inter, JetBrains_Mono } from "next/font/google";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata = {
  title: "Pulsar Docs",
  description:
    "Documentation for the Pulsar game engine — a high-performance, open-source engine built entirely in Rust.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark text-size-large">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans bg-background text-gray-100`}
      >
        <DevModeProvider>
          <Header />
          <NoticeBanner />
          {children}
        </DevModeProvider>
      </body>
    </html>
  );
}
