import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RecordingScreen } from "@/features/recording/recording-screen";
import { DEMO_OWNER_ID } from "@/features/recording/demo";
export const metadata: Metadata = { title: "Record a story" };
export default function RecordPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="studio-page">
        <RecordingScreen ownerId={DEMO_OWNER_ID} autoCamera />
      </main>
      <SiteFooter />
    </>
  );
}
