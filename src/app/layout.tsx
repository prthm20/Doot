import type { Metadata } from "next";
import { Fraunces, Inter, JetBrains_Mono, Noto_Serif_Devanagari } from "next/font/google";
import { Toaster } from "sonner";
import { Header } from "@/components/Header";
import { TestModeBanner } from "@/components/TestModeBanner";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });
const devanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  weight: ["500"],
  variable: "--font-devanagari",
});

export const metadata: Metadata = {
  title: { default: "Doot (दूत) — Your messenger to Indian founders", template: "%s · Doot" },
  description: "Find Indian founders worth writing to, and write to them well.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} ${jetbrains.variable} ${devanagari.variable}`}>
      <body className="min-h-screen">
        <TestModeBanner />
        <Header />
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
        <Toaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
