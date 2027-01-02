import * as lucide from "lucide-react";
import type { NavItem } from "@/types/docs";

const icons = lucide as unknown as Record<string, lucide.LucideIcon | undefined>;

/** Draws the icons that pages name while the site is built, so that the browser does not load them from Lucide. */
export function drawIcons(items: NavItem[], fallback?: string): NavItem[] {
  return items.map((item) => {
    const name = (item.icon as string | undefined) ?? fallback;
    const Icon = name && icons[name];
    if (name && !Icon) throw new Error(`Lucide has no icon "${name}" (${item.slug})`);
    return {
      ...item,
      icon: Icon && <Icon className="size-4 shrink-0" />,
      children: item.children && drawIcons(item.children),
    };
  });
}
