"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { Camera } from "@phosphor-icons/react";
import type { Photo } from "@/shared/contracts/photos";

type PostPhotosProps = {
  photos: Photo[];
  title: string;
  // The back, save, and more buttons that float over the photo on phones.
  overlay?: ReactNode;
};

// Post photos (POST-04). Swipe on phones (native scroll snapping), thumbnails
// on desktop. Both move the same strip, so they always agree.
export default function PostPhotos({ photos, title, overlay }: PostPhotosProps) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function onScroll() {
    const node = strip.current;
    if (!node || node.clientWidth === 0) return;
    setIndex(Math.round(node.scrollLeft / node.clientWidth));
  }

  function show(next: number) {
    const node = strip.current;
    if (!node) return;
    node.scrollTo({ left: next * node.clientWidth, behavior: "smooth" });
    setIndex(next);
  }

  return (
    <>
      <div className="relative h-[290px] w-full bg-brand-box-soft md:aspect-[4/3] md:h-auto lg:overflow-hidden lg:rounded-[24px]">
        {photos.length > 0 ? (
          <div
            ref={strip}
            onScroll={onScroll}
            className="flex size-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
            aria-label="Photos"
            role="region"
          >
            {photos.map((photo, i) => (
              <div key={photo.id} className="relative size-full shrink-0 snap-center">
                <Image
                  src={photo.url}
                  alt={photos.length > 1 ? `${title}, photo ${i + 1} of ${photos.length}` : title}
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 700px, 100vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex size-full items-center justify-center text-brand-box-dark/40">
            <Camera size={40} weight="bold" aria-hidden />
          </div>
        )}

        {overlay}

        {photos.length > 1 && (
          <div
            className="absolute bottom-3.5 left-1/2 flex h-[18px] -translate-x-1/2 items-center gap-1.5 rounded-chip bg-surface-white px-2.5 lg:hidden"
            aria-label={`Photo ${index + 1} of ${photos.length}`}
            role="img"
          >
            {photos.map((photo, i) => (
              <span
                key={photo.id}
                className={i === index ? "h-1.5 w-4 rounded-chip bg-brand-plum" : "size-1.5 rounded-chip bg-ink-400"}
              />
            ))}
          </div>
        )}
      </div>

      {/* Desktop thumbnails, one per photo. */}
      {photos.length > 1 && (
        <ul className="hidden gap-2.5 lg:flex" aria-label="Photo thumbnails">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => show(i)}
                aria-label={`Show photo ${i + 1} of ${photos.length}`}
                aria-current={i === index ? "true" : undefined}
                className={`relative block size-[88px] overflow-hidden rounded-xl bg-brand-box-soft ${i === index ? "border-[3px] border-brand-plum" : ""}`}
              >
                <Image src={photo.thumbUrl} alt="" fill sizes="88px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
