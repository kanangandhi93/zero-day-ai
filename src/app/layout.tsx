import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zero-day-AI — We pause the risk, not the business.",
  description:
    "AI cyber defender with a deterministic, zero-AI policy gate. Built for small businesses.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
