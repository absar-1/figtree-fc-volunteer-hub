# UI/UX Guidelines --- Figtree FC Volunteer Hub

For the current demo flow, see the [evaluator walkthrough](EVALUATOR_GUIDE.md). On phones, verify the entire journey from sign-in to booking or application review, including time selection and visible status messages.

## 1. Overall direction

Create a polished, modern sports-club SaaS product. It should feel
intentionally designed, not like a default AI-generated admin template.

The interface must balance: - A welcoming, simple volunteer
experience. - An efficient, information-rich coordinator experience. - A
consistent Figtree FC brand identity.

Avoid the generic AI look: purple/blue gradients everywhere, excessive
glassmorphism, oversized rounded cards, random decorative icons,
repeated identical card grids and unnecessary charts.

## 2. Two connected experiences

### Volunteer portal

Prioritise the next action: - Welcome and a concise explanation of how
to help. - Browse opportunities. - Search and practical filters. - Clear
date, time, location and remaining places. - Prominent Claim button. -
My Shifts / My Commitments. - Simple interests and profile settings.

Mobile navigation should be easy to reach, with a bottom navigation
pattern where appropriate. Suggested destinations: Explore, My Shifts,
My Interests, Profile.

### Coordinator portal

Prioritise staffing gaps: - Desktop sidebar with clear labels. - Mobile
navigation that remains usable. - Understaffed opportunities near the
top. - Staffing counts and roster details. - Quick create opportunity
action. - Searchable/filterable opportunities and volunteers. - Avoid
dense tables on narrow screens; use responsive cards or a carefully
designed table treatment.

## 3. Brand identity

Use the Figtree FC website as the visual reference. Primary navy:
`#263169`.

Suggested palette: - Primary navy: `#263169` - Deep navy: `#0A0F3D` -
Page background: `#F4F5F8` - Surface/card: `#FFFFFF` - Primary text:
`#2B3136` - Border: `#D5D9E4` - Success: accessible green -
Warning/understaffed: accessible amber - Error/cancelled: accessible red

Do not use status colours as decoration. Colour must be accompanied by
text or an icon so status is not conveyed by colour alone.

## 4. Typography

-   Inter for body text, labels, navigation and controls.
-   Teko may be used selectively for large editorial headings or small
    brand moments.
-   Do not use Teko for long paragraphs, data tables or small labels.
-   Maintain a clear type scale and readable line heights.

## 5. Visual quality

-   Use consistent spacing and alignment.
-   Prefer restrained shadows and subtle borders.
-   Use clear visual hierarchy and generous whitespace.
-   Use consistent icon sizes and stroke weights.
-   Use real interface labels rather than emoji.
-   Use restrained transitions for hover, focus and state changes.
-   Avoid animation that slows down claiming or navigation.
-   Use skeletons only where they improve perceived loading.

## 6. Opportunity cards

Each card should show the information needed to decide quickly: -
Opportunity title. - Job or Duty label. - Date and time, or Job due
date. - Location. - Short description. - Active volunteers / required
target / maximum capacity. - Clear state: Open, Understaffed, Full,
Cancelled or Completed. - One obvious primary action.

Do not hide critical details behind hover interactions.

## 7. Claim interaction

-   The Claim action must be visually prominent.
-   Show a loading state while the claim is processing.
-   Prevent repeated clicks while the request is pending.
-   On success, show confirmation and update the displayed capacity.
-   On failure, explain the reason in plain language.
-   Never show success before the database confirms the claim.

## 8. Coordinator dashboard

The first screen should answer: 1. What needs volunteers? 2. How many
people are still needed? 3. When and where is the duty? 4. What can I do
to fill the gap?

Use meaningful summary values, but make the understaffed roster the main
focus. Charts are optional and should only be used when they add
operational value.

## 9. Responsive behaviour

Design and test at: - Small mobile: 320--375px. - Common mobile:
390--430px. - Tablet: around 768px. - Desktop: 1280px and wider.

Requirements: - No horizontal page overflow. - Touch targets preferably
around 44px or larger. - Forms work with mobile keyboards. - Navigation
is reachable. - Text remains readable. - Tables adapt to small
screens. - Important actions are not hidden at the bottom of long pages.

## 10. Accessibility

-   Use semantic HTML.
-   Provide labels for form controls.
-   Maintain keyboard navigation and visible focus.
-   Use accessible contrast.
-   Do not rely on colour alone.
-   Respect reduced-motion preferences.
-   Provide meaningful button names and accessible dialogs.

## 11. Required states

Design loading, empty, error, success, disabled, full-capacity and
cancelled states. Empty states should explain what the user can do next.

## 12. Visual references

Use selected components and ideas from: - shadcn/ui:
https://ui.shadcn.com/ - Aceternity UI: https://ui.aceternity.com/ -
Magic UI: https://magicui.design/

These are references, not permission to replace the agreed architecture
or install every component. Use a small, consistent set.
