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
      className="group flex flex-col gap-2 rounded-lg border border-border bg-background p-5 transition-all duration-200 hover:border-border-strong"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm leading-snug font-semibold text-foreground transition-colors">
          {title}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {badge && (
            <span className="rounded border border-primary/25 bg-primary/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary">
              {badge}
            </span>
          )}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors" />
        </div>
      </div>
      {desc && <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{desc}</p>}
    </Link>
  );
}
