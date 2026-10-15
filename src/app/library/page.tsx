import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { VideoLibrary } from "@/features/library/video-library";
export const metadata: Metadata = { title: "Your library" };
export default function LibraryPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="library-page">
        <VideoLibrary />
      </main>
      <SiteFooter />
    </>
  );
}
