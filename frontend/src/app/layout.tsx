import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudioFrame: production software for film and video teams",
  description: "Write, break down, visualize, plan and shoot in one connected workspace.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
