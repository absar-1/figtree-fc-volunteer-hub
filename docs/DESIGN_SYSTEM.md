# Design System --- Figtree FC Volunteer Hub

This guide explains the portal’s interface conventions. Use the [live portal](https://figtree-fc-volunteerhub.vercel.app/) and [test checklist](TESTING_CHECKLIST.md) to assess the current experience.

## 1. Design objective

Build a cohesive visual system for a modern volunteer coordination
product. The design should be polished enough for a public competition
demo but practical for everyday club use.

## 2. Design tokens

Define tokens centrally using CSS variables and Tailwind theme
configuration. Avoid hardcoding unrelated shades in individual
components.

### Colour tokens

``` css
:root {
  --brand-primary: #263169;
  --brand-deep: #0A0F3D;
  --background: #F4F5F8;
  --surface: #FFFFFF;
  --foreground: #2B3136;
  --border: #D5D9E4;
}
```

Also define semantic tokens for muted text, focus rings, success,
warning, destructive/error and disabled states. Choose accessible
semantic shades and verify contrast.

### Typography

-   Primary font: Inter.
-   Display accent: Teko, used selectively.
-   Use a consistent scale for page title, section title, card title,
    body, helper text and metadata.
-   Avoid excessively small text.

### Shape and elevation

-   Use a consistent small/medium radius scale.
-   Use subtle borders and restrained shadows.
-   Avoid rounding every element excessively.
-   Use elevation to establish hierarchy, not decoration.

## 3. Component standards

Create reusable components for: - App shell and navigation. - Page
header and breadcrumbs where useful. - Buttons and icon buttons. - Form
fields and validation messages. - Opportunity cards. - Capacity/coverage
indicators. - Status labels. - Confirmation dialogs. - Empty states. -
Loading skeletons. - Toast/alert feedback. - Responsive data table or
roster list.

Use shadcn/ui as the base for accessible primitives. Customise the theme
so it feels like Figtree FC rather than the default shadcn demo.

## 4. Status system

Use consistent text labels: - Open. - Understaffed. - Full. -
Cancelled. - Completed.

Use semantic colours with text labels and, where useful, icons. Do not
make colour the only signal.

## 5. Layout patterns

### Volunteer layout

-   Simple top bar or compact header.
-   Mobile bottom navigation where appropriate.
-   Main content focused on opportunities.
-   Search and filters easy to use.
-   Opportunity details in a clear page or accessible sheet/dialog.
-   My Shifts view with upcoming commitments first.

### Coordinator layout

-   Collapsible sidebar on desktop.
-   Compact mobile navigation.
-   Dashboard summary followed by an actionable understaffed list.
-   Roster views with clear capacity and assignment states.
-   Responsive tables that become cards or horizontally manageable views
    on mobile.

## 6. Interaction and motion

-   Short transitions for hover, focus and state changes.
-   Avoid parallax, excessive animated backgrounds and distracting
    motion.
-   Respect `prefers-reduced-motion`.
-   Use loading states for asynchronous operations.
-   Disable duplicate submissions while requests are pending.

## 7. Design inspiration and repository use

Suggested references: - shadcn/ui: https://ui.shadcn.com/ - Aceternity
UI: https://ui.aceternity.com/ - Magic UI: https://magicui.design/ -
shadcn dashboard examples: https://github.com/shadcn-ui/ui

Do not clone a full repository without checking: - Framework
compatibility (this project uses Vite, not Next.js by default). - React
and Tailwind versions. - Dependencies and licence. - Whether the code
can be integrated cleanly.

Reuse individual compatible components and patterns. Keep the codebase
maintainable and consistent.

## 8. Avoid

-   Generic purple gradients.
-   Glassmorphism as the default surface style.
-   Random colour palettes.
-   Emoji in place of interface icons.
-   Excessive cards and nested cards.
-   Decorative charts with no operational purpose.
-   Inconsistent corner radii and spacing.
-   Tiny low-contrast helper text.
-   Desktop-only tables and navigation.
-   UI elements that look interactive but do nothing.
