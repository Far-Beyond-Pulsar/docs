import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";

interface StartCardProps {
  title: string;
  desc?: string;
  href: string;
  badge?: string;
}

export default function StartCard({ title, desc, href, badge }: StartCardProps) {
  return (
    <Link
      href={docRoute(href)}
      prefetch={false}
      className="group flex flex-col gap-2 bg-background border border-white/[0.07] rounded-lg p-5 hover:border-white/[0.16] hover:bg-background transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-white/85 group-hover:text-white transition-colors leading-snug">
          {title}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="px-2 py-0.5 bg-[#0ea5e9]/15 border border-[#0ea5e9]/25 rounded text-[10px] text-[#0ea5e9] font-semibold tracking-wide">
              {badge}
            </span>
          )}
          <ArrowRight className="w-3.5 h-3.5 text-muted group-hover:text-muted transition-colors shrink-0" />
        </div>
      </div>
      {desc && <p className="text-xs text-muted leading-relaxed line-clamp-2">{desc}</p>}
    </Link>
  );
}
