/**
 * The Indiekraft signature logo, traced from the owner's artwork (public/brand/logo-script.svg).
 * Drawn as a CSS mask so it takes the current text colour: ink in the header, paper on photos.
 * Decorative by default; give `label` where the logo is the only name on the control.
 */
export function LogoMark({ className = "", label }: { className?: string; label?: string }) {
  const mask = "url(/brand/logo-script.svg) center / contain no-repeat";
  return (
    <span
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={`inline-block aspect-[1.75] bg-current ${className}`}
      style={{ mask, WebkitMask: mask }}
    />
  );
}

/** Full-colour logo (signature over the marigold splash and sage stroke, with the tagline). */
export const LOGO_COLOUR = { src: "/brand/logo-colour.webp", width: 1320, height: 660 } as const;
