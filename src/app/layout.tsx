import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VLOG — Leave something behind.", template: "%s · VLOG" },
  description: "A private place for your stories, memories, and the people you love.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
