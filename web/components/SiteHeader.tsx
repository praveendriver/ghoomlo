import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { isRecordingUsage } from "./Clarity";

export function Brand() {
  return (
    <Link href="/" className="brand">
      ghoom<span>lo</span>
    </Link>
  );
}

/**
 * `overlay` places the header on top of a photo hero instead of on the page background.
 * `narrow` matches the header's width to a narrow page so the logo lines up with the content.
 * `minimal` shows only the logo, for single-purpose pages such as the fare watch.
 */
export function SiteHeader({
  signedIn,
  overlay = false,
  narrow = false,
  minimal = false,
}: {
  signedIn: boolean;
  overlay?: boolean;
  narrow?: boolean;
  minimal?: boolean;
}) {
  return (
    <div className={narrow ? "shell narrow" : "shell"}>
      <header className={overlay ? "topbar" : "topbar solid"}>
        <Brand />
        {!minimal && (
          <nav className={signedIn ? "nav signed-in" : "nav"} aria-label="Main">
            {signedIn ? (
              <>
                <Link href="/fare-watch">Fare watch</Link>
                <Link href="/trips">Trips</Link>
                <Link href="/household">Household</Link>
                <Link href="/account">Account</Link>
                <form action={logoutAction}>
                  <button type="submit">Sign out</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/fare-watch">Fare watch</Link>
                <Link href="/login">Sign in</Link>
                <Link href="/signup" className="pill">
                  Create account
                </Link>
              </>
            )}
          </nav>
        )}
      </header>
    </div>
  );
}

export function SiteFooter({
  narrow = false,
  note,
}: {
  narrow?: boolean;
  note?: string;
}) {
  return (
    <footer className="site">
      <div className={narrow ? "shell narrow stack-sm" : "shell stack-sm"}>
        <Brand />
        <p className="small">
          {note ??
            "Ghoomlo drafts trip plans; it does not sell or book travel. Always confirm prices, opening hours, and entry rules with the provider or an official source."}
        </p>
        <p className="small">
          <Link href="/privacy" style={{ color: "#fff" }}>
            Privacy notice
          </Link>
        </p>
        {isRecordingUsage() && (
          <p className="small">
            To improve the site we record how pages are used (taps, scrolling,
            and screens visited) with Microsoft Clarity. What you type into
            forms is masked.
          </p>
        )}
      </div>
    </footer>
  );
}
