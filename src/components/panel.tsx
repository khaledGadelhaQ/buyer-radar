/** A numbered section, like a box on a customs declaration. */
export function Panel({
  no,
  title,
  aside,
  children,
  className = '',
}: {
  no: number;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const id = `panel-${no}`;
  return (
    <section aria-labelledby={id} className={`border border-rule-2 bg-sheet ${className}`}>
      <header className="flex items-baseline gap-2.5 border-b border-rule px-4 py-2.5">
        <span aria-hidden className="grid size-5 shrink-0 translate-y-[-1px] place-items-center border border-ink font-mono text-[11px] leading-none">
          {no}
        </span>
        <h2 id={id} className="font-serif text-[17px] font-semibold leading-tight">
          {title}
        </h2>
        {aside && <div className="ml-auto text-[13px] text-ink-2">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
