@import 'tailwindcss';

/* Colours used by the ready-made components in src/components/ui.tsx. Change the values to match the design;
   keep the names (primary, primary-foreground), because bg-primary and text-primary-foreground are used everywhere. */
@theme {
  --color-primary: #4aa3ff;
  --color-primary-foreground: #0b0d12;
}

/* Two palettes, one switch (ThemeToggle flips data-theme on <html>). Each palette declares --mode.
   Pick the default that fits the mood and keep both complete: page (--bg, --fg), cards and fields (--surface, --border), quiet text (--muted). */
:root {
  --mode: dark;
  --bg: #020617;
  --fg: #f1f5f9;
  --surface: rgb(15 23 42 / 0.6);
  --border: #1e293b;
  --muted: #94a3b8;
}
:root[data-theme='light'] {
  --mode: light;
  --bg: #f8fafc;
  --fg: #0f172a;
  --surface: #ffffff;
  --border: #e2e8f0;
  --muted: #64748b;
}

body {
  background: var(--bg);
  color: var(--fg);
  font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
}
