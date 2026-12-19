# SpendWise AI — Complete Frontend Redesign Notes

## 1. Project Overview & Stack
- **Frontend**: React 18.3.1, TypeScript 5.6.3, Vite 5.4.11, Tailwind CSS 3.4.15
- **Icons**: `lucide-react` ^0.460.0 (outline icons; already installed)
- **Charts**: `recharts` ^2.13.3 (already installed)
- **Auth/Data**: `@supabase/supabase-js` ^2.46.1 (unchanged), FastAPI REST backend via `src/lib/api.ts` (unchanged)
- **Scripts**: `npm run dev` (port 5173), `npm run lint` (`tsc --noEmit`), `npm run build` (`tsc -b && vite build`)

## 2. Files That Must Remain Unchanged
- All backend files (`backend/`, `supabase/`, `datasets/`, `model_evaluation/`)
- `frontend/src/lib/api.ts`
- `frontend/src/lib/format.ts`
- `frontend/src/lib/supabase.ts`
- `frontend/src/types/finance.ts`
- Authentication flow, Supabase session handling, demo mode handling, validation rules, API payloads, and calculations

## 3. Current Route & Component Inventory
Single-page shell (`App.tsx`) with 6 main tabs + drawers/modals:
1. **Home** (`HomeTab.tsx`) — Overview KPIs, quick data input options, charts, goals, upcoming commitments, stability card, recent transactions / CSV monthly breakdown
2. **Money** (`MoneyTab.tsx`) — Sub-sections: Transactions, Bills & Recurring, Loans & EMIs, Family IOUs; add/edit/delete forms, filters, search, compact spending breakdown
3. **Goals** (`GoalsTab.tsx`) — Create/edit/delete goals, custom contributions, Purchase Affordability & Save-First vs Loan/EMI comparison calculator
4. **Save & Benefits** (`SaveBenefitsTab.tsx`) — **HIGH PRIORITY**: Savings summary, priority spending review suggestions (max 3 initially + toggle/details), compact savings options comparison table with expandable details, government benefits finder with compact filters and expandable scheme details
5. **Investments** (`InvestmentsTab.tsx`) — **HIGHEST PRIORITY**: Concise investment category comparison list with View Details drawer/expandable panel, compact filter bar, live data status banner, bond risk & SEBI guidance accessible cleanly, illustrative compounding calculator
6. **Insights** (`InsightsTab.tsx`) — Prioritised summary & findings, Stability Assessment (compact by default with expandable breakdown), Chronos-Bolt statistical forecast, resilience indicators (expandable details), charts, 1-Yr & 10-Yr scenarios, Download Report
7. **Ask AI** (`ChatDrawer.tsx` + `SafeMarkdown.tsx`) — Conversation slide-over drawer with suggested questions, dark theme markdown rendering, citations, loading/error/retry states
8. **Profile & Settings** (`ProfileSettingsModal.tsx`) — Family Profile (members, sharing consent) and Settings & Privacy (household name, state, consent, connected services status, clear data confirmation, sign out)
9. **Shared / Utility**: `AnalysisSessionBar.tsx`, `CsvUploadModal.tsx`, `ConfirmDialog.tsx`, `StabilityCard.tsx`

## 4. Planned Design System
- **Font**: Poppins (weights 400, 500, 600, 700) loaded via Google Fonts in `index.html` with sans-serif fallback
- **Palette**:
  - Main background: `#0A0F0D`
  - Sidebar background: `#101815`
  - Card background: `#151E1A`
  - Raised surface: `#1B2721`
  - Active navigation: `#214D36`
  - Primary emerald: `#10B981`
  - Bright green highlight: `#46C98A`
  - Gold accent: `#D7B56D`
  - Primary text: `#F1F3EF`
  - Secondary text: `#A5B1AB`
  - Muted text: `#7A867F`
  - Expense / negative: `#E77F77`
  - Border: `rgba(255, 255, 255, 0.08)`
- **Shared UI Primitives** (`src/components/ui/`): `Badge`, `ExpandableSection`, `DetailDrawer`, `ProgressBar`, `EmptyState`, `CategoryIcon` (clean Lucide outline icons, zero emojis)

## 5. Verification Plan
- Run `npm run lint` (`tsc --noEmit`) and `npm run build` (`tsc -b && vite build`) after changes
- Start dev server and inspect rendered UI at desktop (1440px, 1280px), tablet (768px), and mobile (375px)
- Verify navigation across all 6 tabs, Ask AI drawer, Profile/Settings modal, CSV Upload modal, expandable details/drawers, filters, forms, and delete confirmation dialogs
- Check zero console errors, keyboard focus indicators, tabular numerals, and dark-theme consistency (no leftover light-theme boxes)
