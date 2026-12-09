import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, House, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { buttonClassName } from "@/components/ui/Button";
import { BRAND, brandSize } from "@/shared/brand";

export const metadata: Metadata = {
  title: "Page not found",
  description:
    "We couldn't find that page. Head back to Trybe and keep exploring.",
};

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-[100svh] flex-1 items-center justify-center overflow-hidden bg-brand-cream px-4 py-8 sm:px-6 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -left-24 size-72 rounded-full bg-brand-lavender-soft blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-full bg-brand-box-soft blur-3xl"
      />

      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[28px] border-[1.5px] border-line bg-surface-white sm:rounded-[36px] lg:grid-cols-[1fr_0.9fr]">
        <div className="order-2 flex flex-col justify-center px-6 pb-8 pt-2 sm:px-10 sm:pb-10 lg:order-1 lg:px-14 lg:py-14">
          <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-chip bg-brand-lavender-soft px-3 py-2 text-label-s tracking-[0.08em] text-brand-plum">
            <Sparkle aria-hidden="true" size={16} weight="bold" />
            404 · A LITTLE DETOUR
          </p>
          <h1 className="font-display text-display-xl text-ink-900 sm:text-[2.75rem] sm:leading-[1.1]">
            Looks like this page wandered off.
          </h1>
          <p className="mt-4 max-w-md text-body-m text-ink-600">
            We couldn&apos;t find what you were looking for. Maybe it traded
            places with something else.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/"
              className={buttonClassName({
                variant: "primary",
                className: "min-h-12",
              })}
            >
              <House aria-hidden="true" size={20} weight="bold" />
              Back to Trybe
            </Link>
            <Link
              href="/#how-it-works"
              className={buttonClassName({
                variant: "secondary",
                className: "min-h-12",
              })}
            >
              Explore Trybe
              <ArrowRight aria-hidden="true" size={20} weight="bold" />
            </Link>
          </div>
        </div>

        <div className="order-1 flex min-h-64 items-center justify-center px-6 pb-4 pt-8 sm:min-h-80 sm:px-10 sm:pt-10 lg:order-2 lg:min-h-[490px] lg:p-10">
          <div className="relative flex aspect-square w-full max-w-[340px] rotate-[-2deg] items-center justify-center rounded-[28px] border-[1.5px] border-line bg-brand-box-soft">
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-[22px] border border-brand-box-dark/20"
            />
            <div className="relative flex size-[68%] items-center justify-center rounded-full bg-surface-white">
              <Image
                {...BRAND.icon}
                {...brandSize(BRAND.icon, 150)}
                alt=""
                priority
                className="h-auto w-[58%] object-contain"
              />
            </div>
            <span className="absolute -top-3 right-5 rotate-[7deg] rounded-chip border-[1.5px] border-line bg-surface-white px-4 py-2 font-display text-display-m text-brand-plum shadow-sm">
              404
            </span>
            <span className="absolute -bottom-3 left-5 flex min-h-11 -rotate-[5deg] items-center gap-2 rounded-chip bg-brand-plum px-4 py-2 text-body-s font-extrabold text-surface-white">
              <Sparkle aria-hidden="true" size={16} weight="fill" />
              LOST IN THE LITTER
            </span>
            <Sparkle
              aria-hidden="true"
              className="absolute top-8 left-8 text-brand-box-dark"
              size={24}
              weight="fill"
            />
            <Sparkle
              aria-hidden="true"
              className="absolute right-8 bottom-10 text-brand-plum"
              size={18}
              weight="fill"
            />
          </div>
        </div>
      </section>
    </main>
  );
}
