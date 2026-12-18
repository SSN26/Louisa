import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Louisa — NVIDIA-Powered AI Laboratory Intelligence Platform",
  description:
    "Enterprise Multi-Tenant LIMS, Scientific Intelligence Engine, ISO/IEC 17025 QMS, Multilingual Voice AI, CEO Analytics, and Client Portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
