import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface PillButtonProps {
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  variant?: "white" | "orange" | "dark";
  children: React.ReactNode;
  className?: string;
}

export function PillButton({
  href,
  onClick,
  type = "button",
  disabled = false,
  variant = "white",
  children,
  className = "",
}: PillButtonProps) {
  const outerStyles = {
    white:
      "bg-white text-neutral-950 hover:bg-neutral-100 shadow-sm",
    orange:
      "bg-[#FF5416] text-white hover:bg-[#FF672F]",
    dark:
      "bg-[#222222] text-white border border-white/10 hover:bg-[#2C2C2C]",
  }[variant];

  const circleStyles = {
    white: "bg-[#FF5416] text-white",
    orange: "bg-white text-[#FF5416]",
    dark: "bg-[#FF5416] text-white",
  }[variant];

  const inner = (
    <>
      <span className="pl-1.5 pr-1">{children}</span>
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5 ${circleStyles}`}
      >
        <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </>
  );

  const baseClass = `group inline-flex items-center justify-between gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-medium tracking-tight transition-all duration-200 disabled:opacity-50 ${outerStyles} ${className}`;

  if (href) {
    return (
      <Link href={href} className={baseClass}>
        {inner}
      </Link>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={baseClass}
    >
      {inner}
    </button>
  );
}
