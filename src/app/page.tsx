import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StoryJourney } from "@/components/story-journey";
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <StoryJourney />
      </main>
      <SiteFooter />
    </>
  );
}
