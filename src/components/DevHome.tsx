import { ArrowRight } from "lucide-react";
import Link from "next/link";
import DocsSearchForm from "@/components/DocsSearchForm";
import StartCard from "@/components/StartCard";
import { DevModeSwitch } from "@/components/DevMode";
import VersionMenu from "@/components/VersionMenu";
import { docRoute } from "@/utils/doc-routes";
import { DEV_SECTION } from "@/utils/audience";

interface DevPage {
  title: string;
  path: string;
  description?: string;
}

export default function DevHome({ pages = [] }: { pages?: DevPage[] }) {
  return (
    <div className="dev-only">
      <div className="docs-home-hero">
        <div>
          <p className="docs-kicker">Engine development</p>
          <h1>Build Pulsar itself.</h1>
          <p>Source builds, engine internals and contributing, for people changing the engine.</p>
          <DocsSearchForm />
          <div className="hero-controls">
            <DevModeSwitch className="dev-switch-inline" />
            <VersionMenu />
          </div>
        </div>
        <nav className="docs-home-nav" aria-label="Developer resources">
          <Link href={docRoute(`/${DEV_SECTION}`)}>
            Start here <ArrowRight size={18} />
          </Link>
          <a href="https://dev.pulsarnative.com">
            Contributor guide <ArrowRight size={18} />
          </a>
          <a href="https://github.com/Far-Beyond-Pulsar/Pulsar-Native">
            Source code <ArrowRight size={18} />
          </a>
        </nav>
      </div>
      <div className="docs-home-index">
        <section>
          <h2 className="docs-section-title mb-6">Developer pages</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {pages.map((page) => (
              <StartCard
                key={page.path}
                title={page.title}
                desc={page.description}
                href={page.path}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
