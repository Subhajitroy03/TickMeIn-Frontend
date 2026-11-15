import type { Metadata } from "next";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import AppFrame from "@/components/AppFrame";

export const metadata: Metadata = {
  title: "goopass Event Check-in – Admin",
  description: "goopass Event Check-In Administration Portal",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AppProvider><AppFrame>{children}</AppFrame></AppProvider></body>
    </html>
  );
}
