import * as lucide from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { NavigationEntry } from "./docs";

function isIcon(value: unknown): value is LucideIcon {
  return (
    typeof value === "function" ||
    (typeof value === "object" && value !== null && "$$typeof" in value)
  );
}

/** Draws the icons that pages name while the site is built, so that the browser does not load them from Lucide. */
export function drawIcons(items: NavigationEntry[], fallback?: string): NavigationEntry[] {
  return items.map((item) => {
    const name = typeof item.icon === "string" ? item.icon : fallback;
    const found: unknown = name ? Reflect.get(lucide, name) : undefined;
    const Icon = isIcon(found) ? found : undefined;
    if (name && !Icon) throw new Error(`Lucide has no icon "${name}" (${item.slug})`);
    return {
      ...item,
      icon: Icon && <Icon className="size-4 shrink-0" />,
      children: item.children && drawIcons(item.children),
    };
  });
}
