import Image from "next/image";
import { Mail, Phone } from "lucide-react";
import { firm, partners } from "@/config/firm";
export function TeamProfiles() {
  if (!firm.approval.partnerPublicationConsent) return null;
  return <section id="team" className="site-container section-space" aria-labelledby="team-heading">
    <p className="eyebrow">The people behind the numbers</p><h2 id="team-heading" className="section-heading mt-4">Personal attention.<br /><em>Professional expertise.</em></h2>
    <div className="team-grid">{partners.map(partner => <article key={partner.fullName} className="team-card">
      <div className="team-card-top">
        {partner.photo && firm.approval.headshotIdentityConfirmed ? <Image src={partner.photo} width={198} height={248} sizes="(max-width: 1023px) 80px, 106px" alt={partner.fullName} className="team-portrait" /> :
          <div className="team-portrait team-initials" role="img" aria-label={`${partner.fullName}, photo not supplied`}>{partner.initials}</div>}
        <div className="min-w-0"><p className="eyebrow mb-2">{partner.title}</p><h3>{partner.fullName}</h3><p className="team-specialisms mt-3">{partner.specialisms}</p></div>
      </div>
      <p className="mt-6">{partner.biography}</p>
      <details><summary>Experience & background</summary><p className="mt-3">{partner.background}</p></details>
      <div className="team-contact">
        {firm.approval.partnerEmailsConfirmed ? <a className="inline-flex items-center gap-2" href={`mailto:${partner.email}`}><Mail className="size-3.5 shrink-0" aria-hidden="true" />{partner.email}</a> : null}
        <a className="inline-flex items-center gap-2" href={`tel:${partner.phoneE164}`}><Phone className="size-3.5 shrink-0" aria-hidden="true" />{partner.phone}</a>
      </div>
    </article>)}</div>
  </section>;
}
