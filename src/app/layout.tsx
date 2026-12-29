import type { Metadata, Viewport } from "next";
import { Readex_Pro } from "next/font/google";
import "./globals.css";

// One family for Latin and Arabic, because attackers and shop owners here use both.
const readex = Readex_Pro({ subsets: ["latin", "arabic"], variable: "--font-readex", display: "swap" });

export const metadata: Metadata = {
  title: "Zero-day-AI: we pause the risk, not the business.",
  description:
    "An AI cyber defender for small businesses. The AI investigates, and fixed rules decide.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e8eef0",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={readex.variable}>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
