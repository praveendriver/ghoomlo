import type { Metadata } from "next";
import Image from "next/image";
import { FareWatchForm } from "@/components/FareWatchForm";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth/session";
import { todayIso } from "@/lib/dates";
import { PHOTOS } from "@/lib/photos";

export const metadata: Metadata = {
  title: "School-holiday fare watch",
  description:
    "Pick where you'd love to go. We email you when we spot a good fare for your family's school holidays.",
};

const STEPS = [
  [
    "Pick places",
    "We fill in the school holidays and long weekends for your city. Change them any time.",
  ],
  ["We watch fares", "For your places, around your dates."],
  [
    "You get an email",
    "When a fare looks good: the price, when we saw it, and a link to book.",
  ],
] as const;

export default async function FareWatchPage() {
  const user = await currentUser();
  return (
    <>
      <main>
        <div className="hero compact on-photo">
          <Image
            src={PHOTOS.goa}
            alt=""
            fill
            priority
            placeholder="blur"
            sizes="100vw"
          />
          <SiteHeader signedIn={Boolean(user)} overlay narrow minimal />
          <div className="shell narrow hero-grid">
            <div className="stack-sm">
              <p className="eyebrow">School-holiday fare watch</p>
              <h1>
                Holiday flights, <em>before the prices climb.</em>
              </h1>
              <p className="hero-lede" style={{ marginTop: 0 }}>
                Pick where you&apos;d love to go. We email you when we spot a
                good fare for the school holidays.
              </p>
            </div>
          </div>
        </div>
        <div className="shell narrow page stack-lg" style={{ paddingTop: 0 }}>
          <section
            className="card raised lift stack"
            aria-labelledby="signup-h"
          >
            <div className="row between fw-card-head">
              <h2 id="signup-h">Start your fare watch</h2>
              <p className="small muted">Free · No account · 20 seconds</p>
            </div>
            <FareWatchForm today={todayIso()} />
          </section>

          <section className="features" aria-label="How it works">
            {STEPS.map(([title, body], i) => (
              <div className="feature stack-sm" key={title}>
                <span className="feature-num">0{i + 1}</span>
                <h3>{title}</h3>
                <p className="muted">{body}</p>
              </div>
            ))}
          </section>
        </div>
      </main>
      <SiteFooter
        narrow
        note="Ghoomlo does not sell tickets. This is an early version: we will not catch every fare drop, and a fare can change between our email and your booking, so the booking site's price is the one that counts."
      />
    </>
  );
}
