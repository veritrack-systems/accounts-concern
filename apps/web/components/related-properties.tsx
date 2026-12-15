"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PropertyCard } from "@/components/property-card";
import type { PropertyListing } from "@/config/properties";

export function RelatedProperties({ listings }: { listings: readonly PropertyListing[] }) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [canPrevious, setCanPrevious] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const update = () => {
      setCanPrevious(track.scrollLeft > 4);
      setCanNext(track.scrollLeft + track.clientWidth < track.scrollWidth - 4);
    };
    update();
    track.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(track);
    return () => {
      track.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [listings.length]);

  function scrollByPage(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: direction * Math.max(track.clientWidth * 0.85, 280),
      behavior: reduced ? "auto" : "smooth",
    });
  }

  if (listings.length === 0) return null;

  return (
    <section className="related-properties" aria-labelledby="related-properties-heading">
      <div className="site-container">
        <div className="related-properties-head">
          <div>
            <p className="eyebrow">Keep exploring</p>
            <h2 id="related-properties-heading" className="section-heading">
              Related properties
            </h2>
          </div>
          <div className="related-properties-controls">
            <button
              type="button"
              aria-label="Previous related properties"
              aria-controls="related-properties-track"
              disabled={!canPrevious}
              onClick={() => scrollByPage(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next related properties"
              aria-controls="related-properties-track"
              disabled={!canNext}
              onClick={() => scrollByPage(1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
        <ul
          ref={trackRef}
          id="related-properties-track"
          className="related-track"
          aria-label="Other property opportunities"
        >
          {listings.map((listing) => (
            <li key={listing.slug} className="related-slide">
              <PropertyCard listing={listing} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
