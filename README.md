# NutriLens

**AI-Powered Personalized Food Decision Advisor.**

Scan any food package and instantly know whether it fits your dietary profile. NutriLens uses Vision AI (GPT-4o) to read ingredient labels, cross-references a 14-table scientific knowledge graph, and generates a personalized recommendation in under 3 seconds.

---

## Architecture

```
mobile/          → React Native (Expo SDK 54) + NativeWind + TanStack Query
api/             → Express.js + PocketBase + GPT-4o Vision
```

### Core Pipeline (12 Stages)

```
Camera → Vision AI OCR → Language Detection → Translation → Product Recognition
→ User Profile Retrieval → Product Data → Ingredient Analysis → Nutrition Analysis
→ Scientific Evidence → Confidence Engine → Recommendation Generator
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- npm 10+

### Install

```bash
# API server
cd api
npm install

# Mobile app
cd ../mobile
npm install
```

### Run

```bash
# Terminal 1 — API server
cd api
node index.js

# Terminal 2 — Mobile app
cd mobile
npx expo start
```

Scan the QR code with Expo Go, or press `w` for web preview.

---

## Project Structure

```
api/
├── index.js                  # Express server + NDIE API routes
├── package.json
└── services/
    ├── db.js                 # PocketBase client wrapper
    └── pipeline/
        ├── pipeline.js       # 12-stage orchestrator
        └── stages/
            ├── 01-scan-input.js
            ├── 02-ocr-processing.js    # GPT-4o Vision integration
            ├── 03-language-detection.js
            ├── 04-translation.js
            ├── 05-product-recognition.js
            ├── 06-user-profile-retrieval.js
            ├── 07-product-data-retrieval.js
            ├── 08-ingredient-analysis.js
            ├── 09-nutrition-facts-analysis.js
            ├── 10-scientific-evidence-retrieval.js
            ├── 11-confidence-engine.js
            └── 12-recommendation-generator.js

mobile/
├── app.json
├── package.json
├── theme.ts
├── app/
│   ├── _layout.tsx
│   └── (app)/
│       ├── _layout.tsx          # Stack navigator
│       ├── index.tsx            # Onboarding + Food Profile
│       ├── scanner.tsx          # Real-time camera scanner
│       ├── report/[scanId].tsx  # Personal Decision Report
│       ├── feedback.tsx         # In-app feedback center
│       ├── paywall.tsx
│       ├── profile-settings.tsx
│       └── breakdown.tsx
└── src/
    ├── hooks/                   # useApp, useAuth, useTheme
    ├── providers/               # AppProvider, ThemeProvider
    ├── db/                      # PocketBase schema + seeds
    └── lib/                     # profile-options, queryClient
```

---

## Database

PocketBase with 14 tables:

- `scans` — product scan history
- `ingredients` — extracted ingredients per scan
- `food_profiles` — user dietary profiles
- `feedback` — user feedback & bug reports
- `knowledge_ingredients` — ingredient knowledge base
- `knowledge_additives` — E-number/additive reference
- `knowledge_allergens` — allergen definitions
- `knowledge_dietary_rules` — dietary rule sets (Halal, Keto, Clean Eating)
- `knowledge_health_conditions` — medical condition guidance
- `knowledge_nutrition` — nutrition threshold data
- `knowledge_scientific_refs` — scientific evidence references
- `knowledge_country_regs` — country-specific regulations
- `knowledge_alternatives` — healthier product alternatives
- `knowledge_evidence_links` — many-to-many evidence-to-ingredient links

---

## Environment Variables

Set these in your deployment environment (Designer + Production):

| Variable | Description |
|----------|-------------|
| `EXPO_PUBLIC_API_URL` | API server base URL |
| `POCKETBASE_URL` | PocketBase instance URL |
| `POCKETBASE_SERVICE_ROLE_KEY` | PocketBase admin key |
| `RAPIDNATIVE_GLOBAL_SERVICES_URL` | Platform services proxy |
| `RAPIDNATIVE_GLOBAL_SERVICES_KEY` | Platform services auth key |
| `USDA_API_KEY` | USDA FoodData Central API key (optional) |

---

## License

Proprietary. All rights reserved.
