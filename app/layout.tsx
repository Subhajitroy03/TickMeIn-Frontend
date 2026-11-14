import type { Metadata } from "next";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import AppFrame from "@/components/AppFrame";

export const metadata: Metadata = { title: "KRATU Event Check-in – Admin", description: "Admin prototype with demonstration data" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AppProvider><AppFrame>{children}</AppFrame></AppProvider></body>
    </html>
  );
}
