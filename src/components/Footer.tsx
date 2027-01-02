import React from "react";
import GithubIcon from "./GithubIcon";

const SECTIONS = [
  {
    title: "Learn",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "Getting Started", href: "/docs/getting-started" },
      { label: "Engine Reference", href: "/docs/core-concepts" },
      {
        label: "Examples",
        href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/tree/main/examples",
      },
    ],
  },
  {
    title: "Community",
    links: [
      {
        label: "GitHub Discussions",
        href: "https://github.com/orgs/Far-Beyond-Pulsar/discussions",
      },
      {
        label: "Contribute",
        href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/CONTRIBUTING.md",
      },
      { label: "Roadmap", href: "https://github.com/orgs/Far-Beyond-Pulsar/projects" },
      { label: "Releases", href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/releases" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "GitHub", href: "https://github.com/Far-Beyond-Pulsar" },
      { label: "Issues", href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues" },
      { label: "Security", href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/security" },
      {
        label: "License",
        href: "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/LICENSE",
      },
    ],
  },
];

// The main website, outside the docs. A Next link would add the docs path to it.
const MAIN_SITE = "/";
const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
const YEAR = new Date().getFullYear();

function PulsarMark() {
  return (
    <img
      src={`${BASE}/assets/pulsar.webp`}
      alt="Pulsar"
      width={20}
      height={20}
      style={{ objectFit: "contain", width: 20, height: 20 }}
    />
  );
}

function FooterCol({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  const isExternal = (href: string) => href.startsWith("http");
  return (
    <div>
      <p className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-4">
        {title}
      </p>
      <ul className="space-y-2.5">
        {links.map(({ label, href }) => (
          <li key={label}>
            <a
              href={href}
              {...(isExternal(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Footer = () => {
  return (
    <footer className="border-t border-border bg-background">
      <div className="max-w-7xl mx-auto px-5 pt-16 pb-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 mb-14">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <a href={MAIN_SITE} className="flex items-center gap-2 mb-4">
              <PulsarMark />
              <span className="text-sm font-semibold text-foreground">Pulsar</span>
            </a>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-[220px]">
              A high-performance game engine built entirely in Rust — custom GPU-driven renderer,
              ECS core, visual scripting. Open source.
            </p>
            <div className="flex items-center gap-3 mt-5">
              <a
                href="https://github.com/Far-Beyond-Pulsar"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-muted-foreground transition-colors"
                aria-label="GitHub"
              >
                <GithubIcon className="w-4 h-4" />
              </a>
            </div>
          </div>

          {SECTIONS.map((s) => (
            <FooterCol key={s.title} title={s.title} links={s.links} />
          ))}
        </div>

        {/* Divider */}
        <div
          className="mb-8"
          style={{
            height: "1px",
            background:
              "linear-gradient(90deg, transparent 0%, rgba(14,165,233,0.2) 30%, rgba(14,165,233,0.2) 70%, transparent 100%)",
          }}
        />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <p className="text-xs text-muted-foreground">
            © {YEAR} Far Beyond Dev. Open source under MPL 2.0.
          </p>
          <div className="flex items-center gap-4">
            <a
              href="https://www.githubstatus.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted-foreground hover:text-muted-foreground transition-colors"
            >
              Status
            </a>
            <a
              href="https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted-foreground hover:text-muted-foreground transition-colors"
            >
              Support
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
