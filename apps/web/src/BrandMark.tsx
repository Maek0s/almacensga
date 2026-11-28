export function RumboLogo({ alt = "Rumbo", className = "" }: { alt?: string; className?: string }) {
  return (
    <div className={`rumbo-wordmark ${className}`}>
      <img src={`${import.meta.env.BASE_URL}rumbo-reference.png`} width={1024} height={576} alt={alt} />
    </div>
  );
}

export function BrandMark() {
  return (
    <div className="flex min-w-0 items-center gap-2.5" role="img" aria-label="Rumbo6">
      <RumboLogo alt="" className="w-10 shrink-0" />
      <span className="sga-brand-name truncate text-xl font-bold tracking-tight">Rumbo6</span>
    </div>
  );
}
