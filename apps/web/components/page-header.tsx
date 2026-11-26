export function PageHeader({ eyebrow, title, lede }: { eyebrow: string; title: string; lede: string }) {
  return <header className="page-header">
    <div className="site-container">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="section-heading">{title}</h1>
      <p>{lede}</p>
    </div>
  </header>;
}
