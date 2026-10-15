import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RecordingScreen } from "@/features/recording/recording-screen";
import { requireAuthenticatedUserForPage } from "@/lib/auth/require-authenticated-user";
export const metadata: Metadata = { title: "Record a story" };
// Retain the account-specific draft flow. The public demo lives at /record.
export default async function RecordPage() {
  const user = await requireAuthenticatedUserForPage();
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="studio-page">
        <RecordingScreen ownerId={user.id} />
      </main>
      <SiteFooter />
    </>
  );
}
