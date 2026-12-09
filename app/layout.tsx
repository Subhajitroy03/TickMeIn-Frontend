import type { Metadata } from "next";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import AppFrame from "@/components/AppFrame";

export const metadata: Metadata = {
  title: "TickmeIn Event Check-in – Admin",
  description: "TickmeIn Event Check-In Administration Portal",
  icons: {
    icon: "/tickmein-icon.svg",
    shortcut: "/tickmein-icon.svg",
    apple: "/tickmein-icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AppProvider><AppFrame>{children}</AppFrame></AppProvider></body>
    </html>
  );
}
