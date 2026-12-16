import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TELEGRAM_URL } from "@/lib/contact";
import { cn } from "@/lib/utils";

const VARIANT_CLASS: Record<"outline" | "ghost" | "secondary" | "default", string> = {
  outline: "border-white/15 bg-white/[0.03]",
  ghost: "text-muted-foreground hover:text-foreground",
  secondary: "",
  default: "bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200",
};

export function ContactButton({
  label = "Contact us",
  variant = "outline",
  size = "default",
  className,
}: {
  label?: string;
  variant?: keyof typeof VARIANT_CLASS;
  size?: "default" | "sm" | "lg";
  className?: string;
}) {
  return (
    <Button asChild variant={variant} size={size} className={cn(VARIANT_CLASS[variant], className)}>
      <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="Contact us on Telegram">
        <Send /> {label}
      </a>
    </Button>
  );
}
