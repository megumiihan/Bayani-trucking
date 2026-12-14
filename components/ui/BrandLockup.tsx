import Image from "next/image";

/** The oval "B" mark from the logo. Its aspect ratio is 192:151. */
export function BrandMark({ height = 36 }: { height?: number }) {
  return (
    <Image
      src="/brand/bayani-mark.webp"
      alt=""
      width={Math.round((height * 192) / 151)}
      height={height}
      priority
      className="shrink-0 select-none"
    />
  );
}

/**
 * Mark + "BAYANI / Trucking Services" lettering, echoing the logo lockup at nav
 * size. Pass `markOnly` where there is no room for the words (collapsed sidebar).
 */
export default function BrandLockup({
  markOnly = false,
  markHeight = 36,
}: {
  markOnly?: boolean;
  markHeight?: number;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <BrandMark height={markHeight} />
      {markOnly ? (
        <span className="sr-only">Bayani Trucking Services</span>
      ) : (
        <span className="flex flex-col leading-none">
          <span className="wordmark text-[1.2rem] uppercase text-brand-700">Bayani</span>
          <span className="mt-1 whitespace-nowrap text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-maroon-800">
            Trucking Services
          </span>
        </span>
      )}
    </span>
  );
}
