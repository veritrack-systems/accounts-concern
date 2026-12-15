"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { PropertyPhoto } from "@/config/properties";

type PropertyGalleryProps = {
  photos: readonly PropertyPhoto[];
  title: string;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function PropertyGallery({ photos, title }: PropertyGalleryProps) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const thumbListRef = useRef<HTMLUListElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const total = photos.length;
  const current = photos[index];

  const go = useCallback(
    (next: number) => setIndex(((next % total) + total) % total),
    [total],
  );

  useEffect(() => {
    const list = thumbListRef.current;
    const thumb = list?.children[index] as HTMLElement | undefined;
    if (!list || !thumb) return;
    const left = thumb.offsetLeft - (list.clientWidth - thumb.clientWidth) / 2;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
  }, [index]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxOpen && !dialog.open) dialog.showModal();
    if (!lightboxOpen && dialog.open) dialog.close();
  }, [lightboxOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => setLightboxOpen(false);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      go(0);
    } else if (event.key === "End") {
      event.preventDefault();
      go(total - 1);
    }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    pointerStart.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
  }

  if (!current || total === 0) return null;

  const label = current.caption ?? current.alt;

  return (
    <div
      className="property-gallery"
      role="region"
      aria-roledescription="carousel"
      aria-label={`${title} photo gallery`}
      onKeyDown={handleKeyDown}
    >
      <div
        className="property-gallery-viewport"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <Image
          key={current.src}
          src={current.src}
          alt={current.alt}
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 760px, 100vw"
          className="property-gallery-image object-cover"
        />
        <button
          type="button"
          className="property-gallery-control property-gallery-prev"
          aria-label="Previous photo"
          onClick={() => go(index - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          className="property-gallery-control property-gallery-next"
          aria-label="Next photo"
          onClick={() => go(index + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
        <button
          type="button"
          className="property-gallery-fullscreen"
          aria-label="Open photo full screen"
          onClick={() => setLightboxOpen(true)}
        >
          <Expand className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="property-gallery-caption">
        <div>
          <p className="property-gallery-count">
            Photo {pad(index + 1)} <span aria-hidden="true">/</span> {pad(total)}
          </p>
          <p className="property-gallery-caption-text">{label}</p>
        </div>
        <p className="property-gallery-hint">Use the arrow keys or swipe</p>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        Photo {index + 1} of {total}: {label}
      </p>

      <ul ref={thumbListRef} className="property-thumbs" aria-label="Choose a photo">
        {photos.map((photo, photoIndex) => (
          <li key={photo.src}>
            <button
              type="button"
              className="property-thumb"
              aria-label={`Show photo ${photoIndex + 1}: ${photo.caption ?? photo.alt}`}
              aria-current={photoIndex === index ? "true" : undefined}
              onClick={() => go(photoIndex)}
            >
              <Image
                src={photo.src}
                alt=""
                fill
                sizes="96px"
                className="object-cover"
                loading="lazy"
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="property-lightbox"
        aria-label={`${title} photo viewer`}
        onKeyDown={handleKeyDown}
        onClick={(event) => {
          if (event.target === event.currentTarget) setLightboxOpen(false);
        }}
      >
        <div className="property-lightbox-bar">
          <p>
            <span className="property-lightbox-code">{title}</span>
            <span className="property-lightbox-count">
              {pad(index + 1)} / {pad(total)}
            </span>
          </p>
          <button
            type="button"
            className="property-lightbox-close"
            aria-label="Close full-screen photo"
            onClick={() => setLightboxOpen(false)}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <figure className="property-lightbox-figure">
          <Image
            key={`lightbox-${current.src}`}
            src={current.src}
            alt={current.alt}
            fill
            sizes="100vw"
            className="object-contain"
          />
        </figure>
        <div className="property-lightbox-footer">
          <button
            type="button"
            className="property-lightbox-nav"
            aria-label="Previous photo"
            onClick={() => go(index - 1)}
          >
            <ChevronLeft aria-hidden="true" /> Previous
          </button>
          <p>{label}</p>
          <button
            type="button"
            className="property-lightbox-nav"
            aria-label="Next photo"
            onClick={() => go(index + 1)}
          >
            Next <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </dialog>
    </div>
  );
}
