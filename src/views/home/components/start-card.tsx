import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";

interface StartCardProps {
  title: string;
  href: string;
  desc?: string;
  badge?: string;
}

export default function StartCard({ title, desc, href, badge }: StartCardProps) {
  return (
    <Link
      href={docRoute(href)}
      className="group flex flex-col gap-2 bg-background border border-divider rounded-lg p-5 hover:border-divider-strong transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-foreground transition-colors leading-snug">
          {title}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="px-2 py-0.5 bg-accent/15 border border-accent/25 rounded text-[10px] text-accent font-semibold tracking-wide">
              {badge}
            </span>
          )}
          <ArrowRight className="w-3.5 h-3.5 text-muted transition-colors shrink-0" />
        </div>
      </div>
      {desc && <p className="text-xs text-muted leading-relaxed line-clamp-2">{desc}</p>}
    </Link>
  );
}
