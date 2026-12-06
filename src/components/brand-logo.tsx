import Image from "next/image";

type BrandLogoProps = {
  size?: "sm" | "md";
};

/**
 * Adaptive brand mark + wordmark that switches between light and dark pushbike icons.
 */
export function BrandLogo({ size = "md" }: BrandLogoProps) {
  const dimension = size === "sm" ? 36 : 40;
  const imageClass = size === "sm" ? "size-9 object-contain" : "size-10 object-contain";
  const titleClass =
    size === "sm"
      ? "text-sm font-extrabold tracking-tight text-[#17211e] dark:text-[#edf2ee]"
      : "text-sm font-extrabold tracking-tight text-[#17211e] dark:text-[#edf2ee] sm:text-base";

  return (
    <>
      <Image
        src="/icon-light.png"
        alt=""
        width={dimension}
        height={dimension}
        className={`${imageClass} block dark:hidden`}
        priority
      />
      <Image
        src="/icon-dark.png"
        alt=""
        width={dimension}
        height={dimension}
        className={`${imageClass} hidden dark:block`}
        priority
      />
      <span className="flex flex-col leading-none">
        <span className={titleClass}>
          PUSHBIKE<span className="text-[#e8593c]">ACADEMY</span>
        </span>
        <span className="mt-1 text-[8px] font-bold tracking-[.24em] text-[#64716b] dark:text-[#9aa89e]">
          INDONESIA
        </span>
      </span>
    </>
  );
}
