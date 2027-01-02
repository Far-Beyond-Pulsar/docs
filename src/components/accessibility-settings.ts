export interface AccessibilitySettings {
  dyslexiaFont: boolean;
  fontSize: "normal" | "large" | "larger";
  highContrast: boolean;
  increaseSpacing: boolean;
  reduceMotion: boolean;
}

export const defaultSettings: AccessibilitySettings = {
  dyslexiaFont: false,
  fontSize: "large",
  highContrast: false,
  increaseSpacing: false,
  reduceMotion: false,
};

export function applySettings(s: AccessibilitySettings) {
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

export function loadAccessibilitySettings(): AccessibilitySettings {
  let settings = defaultSettings;
  try {
    const saved = localStorage.getItem("accessibility-settings");
    if (saved) settings = { ...defaultSettings, ...JSON.parse(saved) };
  } catch {
    // ignore
  }
  applySettings(settings);
  return settings;
}
