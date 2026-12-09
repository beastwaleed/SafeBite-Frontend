# SafeBite Frontend — Simple Overview

## 1. What Is the SafeBite Frontend?
The SafeBite Frontend is the **mobile and web app** that users interact with. It lets consumers scan or search packaged food products in Pakistan, view heavy-metal safety grades (`A–F`) and lab readings, check whether a product fits their personal health profile, compare safer alternatives, and ask questions to an evidence-grounded AI assistant.

It is built with **one shared codebase** that runs on **Android, iOS, and Web**.

---

## 2. Tech Stack (In Simple Words)

| Technology | What It Does |
| :--- | :--- |
| **React Native (`0.88.1`)** | Builds real native mobile screens using JavaScript/TypeScript. |
| **Expo (`~58`)** | Provides ready-to-use tools for camera, secure storage, fonts, and web preview without manual Android/iOS native setup. |
| **TypeScript** | Checks data types before the app runs so API mismatches and typos are caught early. |
| **React Navigation v7** | Handles screen transitions using a **Bottom Tab Bar** (`Home`, `Scan`, `Ask AI`, `Saved`, `Profile`) and **Stack Screens** (for product details and analysis). |
| **Axios** | Sends HTTP requests (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) to the backend API and automatically attaches login tokens. |
| **Expo SecureStore** | Stores the user's JWT login token in encrypted phone storage (`localStorage` on web). |
| **Expo Camera** | Powers live barcode scanning for packaged food products. |
| **Expo Google Fonts** | Uses **Poppins** for clean UI headings/text and **Inter** for scientific numbers and values. |

---

## 3. Folder Structure (`frontend/src/`)

```text
frontend/src/
├── api/          # Backend API calls (auth, products, standards, user, AI chat) + Axios interceptors
├── components/   # Reusable UI pieces (buttons, inputs, cards, brand logos, AI Markdown renderer)
├── config/       # App environment settings (API base URL, timeouts)
├── constants/    # Theme colors, typography, spacing, and shadows
├── context/      # AuthContext (manages login state, user profile, and cold-start checks)
├── navigation/   # RootNavigator, AuthNavigator, and AppNavigator (tabs + stack screens)
├── screens/      # All app pages organized by feature (auth, home, search, scan, product, ai, saved, profile)
├── storage/      # Local storage helpers (JWT tokens, recently viewed items, AI chat history)
├── types/        # TypeScript types matching backend OpenAPI schemas and navigation routes
└── utils/        # Helper logic (health profile evaluator, brand logo URL resolver, food sub-type matcher)
```

---

## 4. App Screens & User Flow

### A. Authentication & Onboarding (`screens/auth/`)
- **SplashScreen**: Checks if a saved login token exists and verifies the session.
- **WelcomeScreen**: Introduces SafeBite with a non-medical disclaimer.
- **CreateAccountScreen & VerifyEmailScreen**: Sign up with email/password and verify using an Email OTP.
- **SignInScreen & ForgotPasswordScreen**: Login (90-day JWT session) and OTP-based password reset.

### B. Home, Search & Barcode Scan
- **HomeDashboardScreen**: Shows greeting, live search bar with instant dropdown suggestions, **Scan a product** & **Search products** shortcuts, **Recently Viewed** carousel with real brand logos, and an **Ask SafeBite** card.
- **SearchProductsScreen**: Supports multi-word search (e.g., brand + product name), category filters, sorting (`A–Z`, `Grade`), persistent recent searches, and recently viewed products.
- **BarcodeScannerScreen**: Scans product barcodes using the phone camera and opens the matching product's safety report.

### C. Product Safety & Analysis (`screens/product/`)
- **ProductDetailScreen**: Displays the brand logo, **Decision-Support Grade (`A–F`)**, **CCI**, **Evidence Level** pill with an `(i)` explanation popup, **Personal Health Profile Assessment**, and quick actions (**Compare**, **Ask AI**, **Save**, **Watch**).
- **ContaminantAnalysisScreen**: Lists tested heavy metals (`Pb`, `Cd`, `Cr`, `Co`, `Cu`) with status pills (`Below Limit`, `Close to Limit`, `Above Limit`, `No Applicable Limit Found`) and expandable cards showing measured concentration, applicable limit, CLR, margin, and standard source.
- **ResultInterpretationScreen**: Explains contaminant findings in plain language.
- **ResearchEvidenceScreen**: Shows the peer-reviewed Pakistani studies, publication years, and DOI/source links.
- **AlternativesScreen & ProductComparisonScreen**: Suggests safer alternatives and compares two products side-by-side—filtered to the **same food sub-type** (e.g., Jam vs. Jam).

### D. Ask SafeBite AI (`screens/ai/`)
- **AskAIScreen**: Evidence-grounded food safety chatbot connected to `POST /api/chat`.
  - Supports **product-focused chat** (passes `productId` when opened from a product) and **general food safety questions**.
  - Renders bold, italic, underline, numbered badges, bullet lists, and `[SRC:...]` citation pills cleanly (`FormattedAnswer.tsx`).
  - Displays collapsible **Verified Sources** cards and handles medical/detox refusals (`Refused`), missing evidence, and rate limits (`429`).
  - Saves conversations locally in **AI Chat History** (`aiChatStorage.ts`) so users can search, resume, or delete past chats.

### E. Saved Products & Profile (`screens/saved/`, `screens/profile/`)
- **SavedProductsScreen**: Two tabs (**Saved** favorites and **Watchlist** for grade-change alerts).
- **ProfileScreen & HealthContextScreen**: Edit user name, give health consent, and toggle up to 10 health tags (`PREGNANCY`, `INFANT`, `KIDNEY_ISSUE`, `HYPERTENSION`, `DIABETES`, `CELIAC`, `NUT_ALLERGY`, `HEART_CONDITION`, `ELDERLY`, `GENERAL_POPULATION`).

---

## 5. Key Frontend Safeguards & Smart Features
- **Encrypted Session & Offline Support**: Tokens are stored in `SecureStore`; if the device has no internet on startup, the app preserves the cached session and shows an offline banner instead of logging the user out.
- **Double-Tap & API Flood Protection**: Buttons disable automatically while loading (`SafeBiteButton`, `isSending` in Ask AI), and search inputs use `setTimeout` debouncing so every keystroke does not spam the server.
- **Relative Brand Logo Resolution (`imageUrl.ts`)**: Automatically resolves backend relative paths (`/api/brands/<slug>/logo`) with fallback icons if an image is unavailable.
- **Smart Single-Word AI Clarification**: Short 1-word inputs (like `"jam"`, `"lead"`, or `"pregnancy"`) show tailored follow-up question chips instead of sending vague queries.

---

## 6. How to Run & Check the Frontend

```bash
# 1. Go to the frontend folder
cd frontend

# 2. Install dependencies
npm install

# 3. Start Expo (choose Android, iOS, or Web)
npm start

# 4. Run directly in Web browser
npm run web

# 5. Verify TypeScript types (should pass with 0 errors)
npx tsc --noEmit
```
