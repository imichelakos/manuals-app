/** Ένα αριθμημένο βήμα του «Βρες το ψηφιακό». */
export function Step({ n, title, icon, children }: { n: number; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card mt-4 p-4">
      <h3 className="mb-3 flex items-center gap-2.5 text-[15px] font-bold">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[13px] font-extrabold text-accent" aria-hidden="true">{n}</span>
        {title}<span className="ml-auto text-xl text-ink-3">{icon}</span>
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
