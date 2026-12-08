import { cn } from "@/components/ui/primitives";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  const dims = {
    sm: "h-7 w-7",
    md: "h-8 w-8",
    lg: "h-14 w-14",
  }[size];

  return (
    <img
      src="/logo.svg"
      alt="InvestLocker"
      draggable={false}
      className={cn(
        "shrink-0 select-none object-contain",
        dims,
        className,
      )}
    />
  );
}
