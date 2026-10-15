import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StoryJourney } from "@/components/story-journey";
export const metadata: Metadata = { title: "Our promise" };
export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <StoryJourney promise />
      </main>
      <SiteFooter />
    </>
  );
}
