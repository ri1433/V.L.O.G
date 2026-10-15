import Link from "next/link";
import { Icon } from "./icon";
export function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/" aria-label="VLOG home" className="wordmark">
        <span className="brand-mark" aria-hidden="true">
          ◒
        </span>{" "}
        VLOG<span className="brand-caption">STORIES THAT STAY.</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/privacy" className="promise-nav">
          Our promise
        </Link>
        <Link href="/library">Library</Link>
        <Link href="/record?camera=1" className="nav-record">
          <Icon name="camera" size={16} />
          <span>Record</span>
        </Link>
      </nav>
    </header>
  );
}
