import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export function AuthShell({ title, description, children }: Readonly<{
  title: string;
  description: string;
  children: ReactNode;
}>) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-lg flex-1 px-6 py-12 sm:py-20">
        <h1 className="text-4xl leading-tight font-medium tracking-tight">{title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-neutral-300">{description}</p>
        <div className="mt-10">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
