# Accessibility and performance verification

The web app targets WCAG 2.2 AA for the public and authenticated journeys. The
following pages are the core manual test set:

- Public: home (including live/results modes), challenges and challenge detail,
  project gallery and project detail, schedule.
- Protected: participant workspace, mentor help, submission workspace,
  organizer console, and contribution tracking.

## Manual browser pass

For each page at a desktop viewport and a narrow mobile viewport:

1. Start at the address bar, press Tab through the page, and confirm that every
   control has a visible focus ring, a useful accessible name, and a logical
   order. Use the skip link before the header controls.
2. Open and close the responsive navigation with Enter/Space and Escape. Confirm
   that the current page is announced and the menu links remain reachable.
3. Operate filters, tabs, forms, validation states, tables, and dialogs without a
   pointer. Confirm errors and successful mutations are announced in the live
   region.
4. With a screen reader, verify the page heading, landmarks, form labels,
   descriptions, status badges, progress bar, links that open a new window, and
   empty/error states.
5. Enable `prefers-reduced-motion` in browser accessibility settings and confirm
   loading pulses, transitions, and scrolling do not create motion.
6. Zoom to 200% and confirm there is no loss of content or horizontal scrolling
   in the core flows.

## Automated checks

Run the production build and typecheck before the browser pass:

```sh
pnpm --filter @workspace/open-finance-build-lab run typecheck
pnpm --filter @workspace/open-finance-build-lab run build
```

When the preview browser has an axe runner available, run axe against each URL
in the manual test set and treat any serious or critical result as a release
blocker. The source also includes explicit labels, landmarks, focus styles,
status announcements, reduced-motion handling, and semantic table/dialog
primitives so the automated and manual checks exercise the same production
surface.

## Privacy and performance checks

- The analytics adapter accepts an allowlisted event name only and sends the
  current route, never form values, private judging data, or user identifiers.
- Public query results may be reused briefly; authenticated query data is
  immediately garbage-collected when inactive and cleared on sign-out.
- Public route modules are lazy-loaded, Google fonts are preconnected and
  requested once, and the production CSP permits a configured analytics origin
  only when one is provided.