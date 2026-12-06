const ready = [
  "Next.js application shell",
  "Design system",
  "PostgreSQL tooling",
  "Test runners",
];

const next = [
  "Authentication and roles",
  "Properties and beds",
  "Billing and the resident portal",
];

export default function Home() {
  return (
    <main className="flex flex-1 items-center px-6 py-16">
      <div className="mx-auto w-full max-w-xl">
        <p className="text-sm font-medium tracking-wide text-primary">
          Hostel and PG management
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          HostelFlow
        </h1>
        <p className="mt-4 text-lg text-foreground">Setup in progress</p>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          This release is the project foundation. Accounts, properties, beds,
          and billing are not available yet.
        </p>
        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          <section>
            <h2 className="text-sm font-medium">Ready</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {ready.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-sm font-medium">Next</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {next.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
