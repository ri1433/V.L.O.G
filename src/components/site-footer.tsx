import Link from "next/link";
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>
        VLOG{" "}
        <span className="muted">/ Virtual Library Overlapping Generations</span>
      </span>
      <span>
        Made for the moments that matter.{" "}
        <Link href="/privacy">Our promise ↗</Link>
      </span>
    </footer>
  );
}
