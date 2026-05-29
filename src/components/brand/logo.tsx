import logoUrl from "@/assets/optimowl-logo.png";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: number;
  withWordmark?: boolean;
  wordmarkClassName?: string;
}

/**
 * OptimOwl mark. The wordmark is rendered in code so it always picks up the
 * theme foreground color and stays crisp at any size.
 */
export function Logo({ className, size = 28, withWordmark = false, wordmarkClassName }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <img
        src={logoUrl}
        alt="OptimOwl"
        width={size}
        height={size}
        className="select-none object-contain"
        style={{ width: size, height: size }}
        draggable={false}
      />
      {withWordmark ? (
        <span className={cn("font-display font-semibold tracking-tight", wordmarkClassName)}>
          OptimOwl <span className="text-primary">KaHoots</span>
        </span>
      ) : null}
    </span>
  );
}
