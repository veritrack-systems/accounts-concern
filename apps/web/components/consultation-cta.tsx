import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
export function ConsultationCta() {
  return <section className="cta-section" aria-labelledby="consultation-heading">
    <div className="site-container cta-inner">
      <div><h2 id="consultation-heading">Your next chapter starts<br className="hidden sm:block" /> with a clear conversation.</h2>
      <p>Tell us where you are and where you want to go. We’ll discuss the right support and agree the next steps with you.</p></div>
      <Button href="/book" variant="secondary" className="shrink-0">Book a consultation <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
    </div>
  </section>;
}
