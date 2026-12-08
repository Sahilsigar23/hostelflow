import { ArrowUpRight, BedDouble, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: AuthShellProps) {
  return (
    <main className="min-h-screen bg-[#faf8f3] min-[780px]:grid min-[780px]:grid-cols-[1.05fr_0.95fr]">
      <aside className="relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-[#22223f] p-6 text-white sm:min-h-[360px] sm:p-9 min-[780px]:sticky min-[780px]:top-0 min-[780px]:h-screen min-[780px]:p-10 xl:p-16">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center opacity-75"
          style={{ backgroundImage: "url('/images/courtyard-reception.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#17182c]/85 via-[#242441]/55 to-[#17182c]/80" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#17182c]/75 via-transparent to-transparent" />

        <Link
          href="/"
          className="relative inline-flex w-fit items-center gap-2.5 rounded-full border border-white/15 bg-black/15 px-3 py-2 backdrop-blur-md"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-amber-200 text-[#252541]">
            <BedDouble className="size-4" />
          </span>
          <span className="font-heading text-sm font-semibold tracking-tight">
            HostelFlow
          </span>
          <ArrowUpRight className="ml-1 size-3.5 text-white/60" />
        </Link>

        <div className="relative mt-12 max-w-xl min-[780px]:mt-0">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-200">
            <span className="size-1.5 rounded-full bg-amber-300" />
            {eyebrow}
          </p>
          <h1 className="mt-4 font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/75 sm:text-base sm:leading-7">
            {description}
          </p>
        </div>

        <div className="relative mt-8 hidden items-center gap-2.5 text-xs font-medium text-white/65 sm:flex min-[780px]:mt-12">
          <ShieldCheck className="size-4 text-amber-200" />A thoughtful
          workspace for people who make a place feel like home.
        </div>
      </aside>

      <section className="flex min-h-[calc(100vh-300px)] items-center justify-center px-4 py-10 sm:px-8 min-[780px]:min-h-screen min-[780px]:px-6 min-[780px]:py-12 lg:px-10">
        <div className="w-full max-w-xl">{children}</div>
      </section>
    </main>
  );
}
