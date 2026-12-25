import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { SIGN_IN_PATH, SIGN_UP_PATH } from "@/rules/paths";

const steps = [
  {
    title: "Tell us where you’re going",
    text: "Add your destination, date, and time.",
  },
  {
    title: "Find your group",
    text: "See who’s heading the same way around the same time.",
  },
  {
    title: "Ride together",
    text: "Join a group you like, or start your own.",
  },
];

export default function LandingPage() {
  return (
    <>
      <section className="py-16 sm:py-24">
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-6xl">
          Someone on campus is going your way.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Airport, station, or back to campus. Team up with IIIT Bangalore students on the same route, and share
          the cab.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href={SIGN_UP_PATH} className={buttonStyles.primary}>
            Sign up
          </Link>
          <Link href={SIGN_IN_PATH} className={buttonStyles.quiet}>
            Sign in
          </Link>
        </div>
      </section>

      <section aria-labelledby="how-it-works" className="border-t border-line py-12">
        <h2 id="how-it-works" className="text-xl font-bold">
          How it works
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {steps.map(({ title, text }, index) => (
            <li key={title} className="rounded-xl border border-line bg-white p-5">
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full bg-cab font-bold"
              >
                {index + 1}
              </span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1 text-balance text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
