"use client";

import { useState, useEffect } from "react";
import { Accessibility, X, Type, Eye, Zap, AlignJustify } from "lucide-react";

export interface AccessibilitySettings {
  dyslexiaFont: boolean;
  fontSize: "normal" | "large" | "larger";
  highContrast: boolean;
  increaseSpacing: boolean;
  reduceMotion: boolean;
}

const defaultSettings: AccessibilitySettings = {
  dyslexiaFont: false,
  fontSize: "large",
  highContrast: false,
  increaseSpacing: false,
  reduceMotion: false,
};

function applySettings(s: AccessibilitySettings) {
  const html = document.documentElement;
  html.classList.toggle("dyslexia-font", s.dyslexiaFont);
  html.classList.toggle("high-contrast", s.highContrast);
  html.classList.toggle("increase-spacing", s.increaseSpacing);
  html.classList.toggle("reduce-motion", s.reduceMotion);
  html.classList.remove("text-size-large", "text-size-larger");
  if (s.fontSize !== "normal") {
    html.classList.add(`text-size-${s.fontSize}`);
  }
}

interface ToggleRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

function ToggleRow({ icon, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors ${
        checked ? "border border-border bg-accent" : "border border-transparent hover:bg-card"
      }`}
      role="switch"
      aria-checked={checked}
      aria-label={`${label}: ${checked ? "on" : "off"}`}
    >
      <div className={`flex-shrink-0 ${checked ? "text-primary" : "text-muted-foreground"}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className={`text-sm font-semibold ${checked ? "text-primary" : "text-foreground"}`}>
          {label}
        </div>
        <div className="truncate text-xs text-muted-foreground">{description}</div>
      </div>
      {/* Toggle switch */}
      <div
        className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors ${
          checked ? "bg-primary" : "bg-border-strong"
        }`}
        aria-hidden="true"
      >
        <div
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-foreground shadow transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </div>
    </button>
  );
}

export default function AccessibilityPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [settings, setSettings] = useState<AccessibilitySettings>(defaultSettings);

  // Load persisted settings on mount
  useEffect(() => {
    // The default text size is a class too, so it must be applied without saved settings.
    applySettings(defaultSettings);
    try {
      const saved = localStorage.getItem("accessibility-settings");
      if (saved) {
        const parsed: AccessibilitySettings = { ...defaultSettings, ...JSON.parse(saved) };
        setSettings(parsed);
        applySettings(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const update = <K extends keyof AccessibilitySettings>(
    key: K,
    value: AccessibilitySettings[K],
  ) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    applySettings(next);
    try {
      localStorage.setItem("accessibility-settings", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const reset = () => {
    setSettings(defaultSettings);
    applySettings(defaultSettings);
    try {
      localStorage.removeItem("accessibility-settings");
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* Floating toggle button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className={`fixed right-4 bottom-[76px] z-50 flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition-all focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-black focus:outline-none ${
          isOpen
            ? "bg-primary/80 text-primary-foreground"
            : "bg-primary text-primary-foreground hover:bg-primary/80"
        }`}
        aria-label={isOpen ? "Close accessibility panel" : "Open accessibility panel"}
        aria-expanded={isOpen}
        title="Accessibility options"
      >
        <Accessibility className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Floating panel */}
      {isOpen && (
        <div
          className="fixed right-4 bottom-[136px] z-50 w-72 rounded-lg border border-border bg-card p-4 shadow-2xl"
          role="dialog"
          aria-modal="false"
          aria-label="Accessibility settings"
        >
          {/* Header */}
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Accessibility className="h-4 w-4" aria-hidden="true" />
              Accessibility
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={reset}
                className="rounded px-1 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus:ring-1 focus:ring-border-strong focus:outline-none"
                aria-label="Reset all accessibility settings to default"
              >
                Reset
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded p-1 transition-colors hover:bg-card focus:ring-1 focus:ring-border-strong focus:outline-none"
                aria-label="Close accessibility panel"
              >
                <X className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {/* Dyslexia-friendly font */}
            <ToggleRow
              icon={<Type className="h-4 w-4" aria-hidden="true" />}
              label="Dyslexia-friendly font"
              description="OpenDyslexic typeface"
              checked={settings.dyslexiaFont}
              onChange={(v) => update("dyslexiaFont", v)}
            />

            {/* High contrast */}
            <ToggleRow
              icon={<Eye className="h-4 w-4" aria-hidden="true" />}
              label="High contrast"
              description="Increase color contrast"
              checked={settings.highContrast}
              onChange={(v) => update("highContrast", v)}
            />

            {/* Increase spacing */}
            <ToggleRow
              icon={<AlignJustify className="h-4 w-4" aria-hidden="true" />}
              label="Increase spacing"
              description="More line & letter spacing"
              checked={settings.increaseSpacing}
              onChange={(v) => update("increaseSpacing", v)}
            />

            {/* Reduce motion */}
            <ToggleRow
              icon={<Zap className="h-4 w-4" aria-hidden="true" />}
              label="Reduce motion"
              description="Minimise animations"
              checked={settings.reduceMotion}
              onChange={(v) => update("reduceMotion", v)}
            />

            {/* Text size */}
            <div className="flex items-center gap-3 rounded-lg border border-transparent p-2">
              <div className="flex-shrink-0 text-muted-foreground" aria-hidden="true">
                <Type className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-foreground">Text size</div>
                <div className="text-xs text-muted-foreground">Scale body text</div>
              </div>
              <div className="flex items-center gap-1" role="group" aria-label="Text size options">
                {(
                  [
                    { value: "normal", label: "A", title: "Small text size", className: "text-xs" },
                    {
                      value: "large",
                      label: "A",
                      title: "Default text size",
                      className: "text-sm",
                    },
                    {
                      value: "larger",
                      label: "A",
                      title: "Large text size",
                      className: "text-base",
                    },
                  ] as const
                ).map(({ value, label, title, className }) => (
                  <button
                    key={value}
                    onClick={() => update("fontSize", value)}
                    className={`flex h-8 w-8 items-center justify-center rounded transition-colors focus:ring-1 focus:ring-primary focus:outline-none ${className} ${
                      settings.fontSize === value
                        ? "bg-card text-primary"
                        : "bg-card text-muted-foreground hover:bg-border-strong"
                    }`}
                    aria-label={title}
                    aria-pressed={settings.fontSize === value}
                    title={title}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            Settings saved automatically
          </p>
        </div>
      )}
    </>
  );
}
