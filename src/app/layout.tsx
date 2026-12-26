import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CampusRide", template: "%s · CampusRide" },
  description: "Team up with IIIT Bangalore students on the same route, and share the ride.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="flex min-h-dvh flex-col bg-paper text-ink antialiased">{children}</body>
    </html>
  );
}
