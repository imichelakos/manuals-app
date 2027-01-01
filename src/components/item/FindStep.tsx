/** Μία κάρτα του «Βρες το ψηφιακό». */
export function Step({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card mt-4 p-4" aria-label={title}>
      <h3 className="mb-3 flex items-center gap-2.5 text-[15px] font-bold"><span className="text-xl text-accent">{icon}</span>{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
