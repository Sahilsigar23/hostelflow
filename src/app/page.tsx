import {
  ArrowDown,
  ArrowRight,
  BedDouble,
  Building2,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getAuthenticatedUser, getUserAccessSummary } from "@/lib/permissions";

async function AuthenticatedStatusAction() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return (
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/signup"
          className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
        >
          Start your workspace
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link
          href="/login"
          className="inline-flex h-12 items-center justify-center rounded-full border border-border/80 bg-white/75 px-6 text-sm font-semibold text-foreground shadow-sm backdrop-blur transition-colors hover:bg-white"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const access = await getUserAccessSummary(user);
  const targetHref = access.staffMembership ? "/overview" : "/portal";
  const targetLabel = access.staffMembership
    ? "Open Operations Dashboard"
    : "Open Resident Portal";

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <Link
        href={targetHref}
        className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
      >
        {targetLabel}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <span className="rounded-full border border-border/70 bg-white/70 px-3 py-2 text-xs text-muted-foreground backdrop-blur">
        Signed in as {user.email}
      </span>
    </div>
  );
}

const FEATURES = [
  {
    icon: Building2,
    number: "01",
    title: "Know every space",
    body: "See properties, rooms, and beds together. Keep availability clear as stays change.",
    tone: "bg-violet-100 text-violet-700",
  },
  {
    icon: ShieldCheck,
    number: "02",
    title: "Give teams clarity",
    body: "The right people get the right view, from resident support to property operations.",
    tone: "bg-emerald-100 text-emerald-700",
  },
  {
    icon: Wallet,
    number: "03",
    title: "Keep money in view",
    body: "Bring billing, collections, expenses, and resident ledgers into one clear workflow.",
    tone: "bg-amber-100 text-amber-800",
  },
  {
    icon: Wrench,
    number: "04",
    title: "Stay ahead of the details",
    body: "Coordinate maintenance and announcements without losing the human touch.",
    tone: "bg-rose-100 text-rose-700",
  },
] as const;

export default function Home() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#faf8f3] text-[#20213a]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:radial-gradient(#a7a5b8_0.7px,transparent_0.7px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
      />

      <header
        id="top"
        className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12"
      >
        <Link href="/" className="group inline-flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-[#232342] text-amber-200 shadow-lg shadow-[#232342]/15 transition-transform group-hover:-rotate-3">
            <BedDouble className="size-5" />
          </span>
          <span>
            <span className="block font-heading text-lg font-semibold leading-tight tracking-tight">
              HostelFlow
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">
              Property care, simplified
            </span>
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-8 md:flex"
        >
          <Link
            href="#features"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Platform
          </Link>
          <Link
            href="#for-hostels"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            For hostels &amp; PGs
          </Link>
        </nav>

        <Link
          href="/login"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border/80 bg-white/75 px-4 text-sm font-semibold shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:bg-white"
        >
          Sign in
          <ArrowRight className="size-4 text-primary" />
        </Link>
      </header>

      <section className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 pb-16 pt-8 sm:px-8 min-[780px]:grid-cols-[0.88fr_1.12fr] min-[780px]:gap-8 lg:gap-14 lg:px-12 lg:pb-24 lg:pt-12">
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-white/75 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-primary shadow-sm backdrop-blur">
            <Sparkles className="size-3.5" />A better way to run shared living
          </p>
          <h1 className="mt-6 font-heading text-[3.6rem] font-semibold leading-[0.98] tracking-[-0.055em] sm:text-6xl min-[780px]:text-[3.1rem] lg:text-[3.9rem] xl:text-[4.8rem] 2xl:text-[5.7rem]">
            Make room
            <br />
            for{" "}
            <span className="relative inline-block text-primary">
              better
              <svg
                aria-hidden="true"
                viewBox="0 0 220 16"
                className="absolute -bottom-1 left-0 w-full text-amber-400"
                fill="none"
              >
                <path
                  d="M4 10.5C54 2 153 1 216 8.5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="7"
                />
              </svg>
            </span>
            <br />
            living.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            The calm, clear workspace for hostel and PG teams. Bring rooms,
            residents, billing, and daily operations together — so there&apos;s
            more room to focus on the people who stay with you.
          </p>

          <Suspense
            fallback={
              <div className="mt-8">
                <Link
                  href="/signup"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
                >
                  Start your workspace
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            }
          >
            <AuthenticatedStatusAction />
          </Suspense>

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              For private hostels &amp; PGs
            </span>
            <span className="hidden h-4 w-px bg-border sm:block" />
            <span>Built for owners, teams, and residents</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[690px] lg:ml-auto">
          <div className="absolute -right-4 -top-5 size-28 rounded-full bg-amber-200/70 blur-2xl sm:-right-8 sm:-top-8 sm:size-40" />
          <div className="absolute -bottom-7 -left-7 size-32 rounded-full bg-violet-200/60 blur-3xl" />

          <div
            role="img"
            aria-label="Sunlit, welcoming accommodation with a shared lounge and comfortable bed"
            className="relative min-h-[390px] overflow-hidden rounded-[2rem] bg-cover bg-center shadow-2xl shadow-[#282541]/20 sm:min-h-[500px] lg:min-h-[550px]"
            style={{ backgroundImage: "url('/images/hero-hostel.jpg')" }}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-[#121522]/15 via-transparent to-[#121522]/75" />
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/40 bg-white/85 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#252643] shadow-lg backdrop-blur-md sm:left-7 sm:top-7">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Space to feel at home
            </div>

            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-5 p-6 text-white sm:p-8 min-[1000px]:flex-row min-[1000px]:items-end min-[1000px]:justify-between">
              <div className="max-w-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200">
                  The bigger picture
                </p>
                <p className="mt-2 font-heading text-3xl leading-tight tracking-tight sm:text-4xl">
                  Great stays start behind the scenes.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/20 bg-white/15 px-4 py-3 backdrop-blur-xl">
                <span className="flex size-10 items-center justify-center rounded-xl bg-amber-200 text-[#292744]">
                  <Building2 className="size-5" />
                </span>
                <span>
                  <span className="block text-xs font-semibold text-white">
                    One connected workspace
                  </span>
                  <span className="mt-0.5 block text-[11px] text-white/70">
                    From first room to final ledger
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="absolute -bottom-5 left-5 hidden items-center gap-3 rounded-2xl border border-white/70 bg-white/95 p-3 pr-5 shadow-xl shadow-[#282541]/15 backdrop-blur sm:flex lg:-left-8">
            <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="size-5" />
            </span>
            <span>
              <span className="block text-xs font-bold text-foreground">
                Thoughtful by design
              </span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                Clear access for every role
              </span>
            </span>
          </div>
        </div>
      </section>

      <section
        id="features"
        className="scroll-mt-8 border-t border-[#282541]/[0.07] bg-white/55 px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="mb-9 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                Everything in its place
              </p>
              <h2 className="mt-3 max-w-2xl font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                Fewer loose ends.
                <br className="hidden sm:block" /> More room to welcome.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-muted-foreground">
              A thoughtful toolkit for the moving parts of shared living — made
              clear for the people who use it every day.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.number}
                  className="group relative overflow-hidden rounded-2xl border border-border/70 bg-white/90 p-5 shadow-[0_8px_24px_-22px_oklch(0.25_0.06_275/0.55)] transition-all duration-200 hover:-translate-y-1 hover:border-primary/20 hover:shadow-lg hover:shadow-primary/5 sm:p-6"
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={`flex size-11 items-center justify-center rounded-2xl ${feature.tone}`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="font-mono text-xs font-medium text-muted-foreground/60">
                      {feature.number}
                    </span>
                  </div>
                  <h3 className="mt-6 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {feature.body}
                  </p>
                  <div className="pointer-events-none absolute -bottom-10 -right-10 size-28 rounded-full bg-primary/[0.035] transition-transform duration-300 group-hover:scale-150" />
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="for-hostels"
        className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:px-12 lg:py-20"
      >
        <div className="relative min-h-[270px] overflow-hidden rounded-[1.75rem] bg-cover bg-center shadow-xl shadow-[#282541]/15 sm:min-h-[360px]">
          <div
            role="img"
            aria-label="Bright shared hostel room with comfortable bunk beds"
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage: "url('/images/courtyard-reception.jpg')",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171b29]/65 via-transparent to-transparent" />
          <div className="absolute bottom-5 left-5 flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3 py-2 text-xs font-medium text-white backdrop-blur-md">
            <BedDouble className="size-4 text-amber-200" />
            Made for the everyday
          </div>
        </div>

        <div className="max-w-xl">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-primary">
            <CreditCard className="size-4" />
            The details matter
          </p>
          <h2 className="mt-4 font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            A smoother stay,
            <br />
            from check-in to checkout.
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base">
            Keep the practical things — room assignments, payments, resident
            requests, and notices — connected in one place. So your team can
            spend less time chasing details and more time making people feel
            welcome.
          </p>
          <Link
            href="#features"
            className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold text-primary"
          >
            Explore the platform
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-[#282541]/[0.08] bg-white/60 px-5 py-5 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="font-semibold text-foreground">HostelFlow</span>
          <span>Thoughtful operations for shared living.</span>
          <Link
            href="#top"
            className="inline-flex items-center gap-1 font-medium transition-colors hover:text-foreground"
          >
            Back to top <ArrowDown className="size-3.5 rotate-180" />
          </Link>
        </div>
      </footer>
    </main>
  );
}
