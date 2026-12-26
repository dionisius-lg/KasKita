# KasKita — Offline-First Family Finance Tracker

**KasKita** (*Kas Keluarga Kita*) is an offline-first mobile application built with **Bare React Native CLI**, **WatermelonDB**, and **Supabase** for managing shared household finances. It works 100% offline on the device and synchronizes automatically to the cloud when an internet connection is available.

---

## Features

- **Offline-First Shared Ledger:** Record expenses, income, and inter-wallet transfers without requiring an active internet connection.
- **Multi-Wallet & Balance Reconciliation:** Manage multiple accounts (bank, cash, e-wallet) with automatic balance updates and post-sync reconciliation.
- **Custom Cut-Off Cycle & Budget Alerts:** Track monthly spending against a configurable cut-off day and target budget, with an in-app full-screen warning modal when the budget limit is reached.
- **History & Reports:** Filterable monthly transaction history with lazy loading, swipe navigation between months, edit/delete support, and category-based expense breakdowns.
- **Receipt Photos & Auto-Cleanup:** Attach camera/gallery receipt photos that upload asynchronously in the background, with optional 90-day auto-cleanup to preserve cloud storage quota.
- **Genesis Admin & Role-Based Access:** One-time Super Admin setup on first launch, with per-member permission controls and password recovery via deep link (`kaskita://reset-password`).

---

## Tech Stack

- **Framework:** React Native CLI (Bare workflow, no Expo)
- **Language:** TypeScript (Strict Mode)
- **Local Database:** WatermelonDB (SQLite + JSI)
- **State Management:** Zustand (with WatermelonDB `localStorage` persistence)
- **Backend / Cloud:** Supabase (Auth, PostgreSQL + RLS, RPC Sync, Storage)

---

## Getting Started

### Prerequisites

- **Node.js** >= 22.11.0
- **JDK 17**
- **Android Studio** & Android SDK (`ANDROID_HOME` configured)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase

1. Create a new project at [supabase.com](https://supabase.com).
2. Apply the database schema using **Supabase CLI** (recommended):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-id>
   npx supabase db push
   ```
   *(Alternatively, you can copy and run [`supabase/schema.sql`](supabase/schema.sql) manually in the Supabase **SQL Editor**.)*
3. Under **Authentication → URL Configuration**, add `kaskita://reset-password` to **Redirect URLs** (for password reset deep linking).
4. Copy `.env.example` to `.env` and fill in your Supabase credentials:

```bash
cp .env.example .env
```

```env
SUPABASE_URL=https://<your-project-id>.supabase.co
SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
```

### 3. Run the App

Start Metro in one terminal:

```bash
npm start
```

Run on Android in another terminal:

```bash
npm run android
```

### 4. Build Release APK (Android)

```bash
cd android
./gradlew clean
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The generated APK will be located at:
`android/app/build/outputs/apk/release/app-release.apk`

---

## Testing

```bash
npm test
```
