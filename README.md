# Usama Lahori POS – Android mobile app

Separate **React Native / Expo SDK 54** JavaScript app for the existing Usama Lahori POS. It uses the same restaurant logo, maroon/cream/gold theme, existing PostgreSQL/Express backend and business accounts. No change to the desktop or backend repositories.

## Run locally

Requirements: Node.js 20.19+ (Node 22 LTS recommended), npm, Android Studio and JDK 17 for a local native build.

```powershell
npm ci
npx expo start
```

Open Expo Go (SDK 54 compatible) or use an Android development build. The default API is `https://usama-lahori-backend-f09m.onrender.com`. Set `EXPO_PUBLIC_API_URL` in a local .env to override; see .env.example. Do not put passwords or tokens in .env.

## APK (Windows local, no EAS cloud build)

Install Android Studio, SDK/platform tools, and JDK 17. Configure ANDROID_HOME and JAVA_HOME. In PowerShell:

```powershell
npm ci
npx expo prebuild --platform android
cd android
.\gradlew.bat assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`. This is a debug/testing build. To generate a signed distribution APK, configure your own Android signing key or use an EAS preview build:

```powershell
npx eas-cli login
npx eas-cli build -p android --profile preview
```

EAS may prompt to link/create your own Expo project. The preview profile builds an APK; production builds an AAB. No signing key is included.

## Implemented screens

- Secure token login, account request, pending-role screen, forgot/reset password, profile and password changes.
- Cashier POS: category/search, menu items and deals with server images, dining table availability, responsive ticket, quantities, discount, dine-in/takeaway/delivery, save and reopen orders.
- Orders: search/filter, detail, edit unpaid open tickets, cancel, settle payment.
- Payments: cash received/change, card/bank/other payment records; server-confirmed completion, outstanding balance, receipt history, Android print dialog and PDF sharing.
- Admin dashboard with aggregate order/stock statistics, categories, products, deals, dining tables, staff role/activation, inventory, stock usage, order and payment records, audit logs.
- Admin and POS navigation; user and data scoped to logged-in business, session stored in Expo SecureStore.

## Backend contracts

Existing API names are preserved, including spellings `/menu/categery`, `/inventery`, `/aduit`. Login obtains a bearer token and fetches `/user/my`. The POS calls `/order/create`, `/order/update/:id`, `/order/get/:id`, `/order/cancel/:id`, `/order/complete/:id`. Payment completion uses the implemented backend endpoint, not the desktop UI's unsupported /order/pay route. For partial payments, record only the remaining balance via /payment/create, then complete without another payment amount. Receipts use the returned order with its items and payments.

Card / Bank transfer / Wallet are records for payment collected outside the app, **not** a payment gateway. Android printing uses the OS print service; the original Windows Electron-specific thermal printer bridge is not usable on Android. The original backend has a MANAGER/WORKER role naming discrepancy and lacks idempotency keys for order creation/completion; if a network request times out, check the Orders list before repeating a mutation. Production hardening needs backend changes, which this mobile-only project does not make.

## Verification

```powershell
npm test
npm run test:ui
npx expo install --check
npm run check
```

Use a test restaurant/staff account to verify login, category and product creation, dining table ticket, completion and print on actual Android hardware before deploying to production. No live data mutations are performed during automated tests.
