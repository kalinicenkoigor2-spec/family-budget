# Family Budget · Семейный бюджет

Offline Android budgeting for household income, expenses, scheduled bills, savings and a safe daily spending limit. The calculation considers dated cash flows and balances over 90 days. It does not connect to banks, contain ads, require an account or collect telemetry.

## Install and updates

[Download signed APK](https://github.com/kalinicenkoigor2-spec/family-budget/releases/latest) · [Connect independent F-Droid repository](https://kalinicenkoigor2-spec.github.io/family-budget/). The developer's independent repository is not the main F-Droid.org catalog. Скачать приложение и подключить обновления: [Семейный бюджет](https://kalinicenkoigor2-spec.github.io/family-budget/).

## Build and verification

Source code: MIT (see LICENSE.txt). Android 8+ (API 26) with Android System WebView 80 or newer, target API 35. A missing or older WebView displays a native update notice; a current WebView is recommended. No external runtime libraries.

Compatibility candidate: **1.2.21**, version code **141**. Existing release **1.2.20** remains the reference for the signed APK hash below. No changes to payroll or finance features. Versioned CSV uses stable account IDs, reports conflicting transaction IDs and escapes formula-like text reversibly. Old CSV files remain supported; ambiguous account names are skipped with a warning. Forecast values, financial logic, storage and light/dark design are unchanged.

Built with Android SDK Platform 35 revision 2, Build Tools 35.0.1, Eclipse ECJ 3.40.0, OpenJDK 21, Python 3 and Info-ZIP zip. Download the Android SDK and ECJ from their official repositories. Set `ANDROID_HOME` and `ECJ_JAR` to the SDK and compiler; then run `./build-unsigned.sh`. The output is `dist/FamilyBudget-unsigned.apk`; the script never loads a signing key. ZIP timestamps and stored-entry alignment are deterministic.

ECJ 3.40.0 Maven coordinates: `org.eclipse.jdt:ecj:3.40.0`.
ECJ JAR SHA-256: `05cc22a24e7982970f63a405fc6c820bc80b806f27f3c5a6236fc475f8f7152b`.
Android platform android.jar SHA-256: `4566663c3876e022b4fa4ced8c8697c4ab1688267f090114fd92d027b32e619b`.

Developer APK 1.2.20: SHA-256 `e1d9b1dbe8f18188146d1b9638c9c4483f7a4ab528d015ab8afa16b6f6bf9335`. Signing certificate SHA-256 `eab1997b9895550952fb2fddbd4f33bebc93815ca219b08155bac321c7d835bb`.

Use `apksigcopier compare --unsigned <signed-apk> dist/FamilyBudget-unsigned.apk` with `apksigner` on PATH. Local verification reproduced the original signed file byte-for-byte; independent F-Droid main-catalog verification is still required. `node --test tests/*.test.cjs` runs synthetic smoke checks. `CHROMIUM=/path/to/chrome python3 tests/graphite-theme-ui.py` checks the themes and demo ledger with Playwright. No personal data or production backups included.

## Privacy and updates

All financial data are entered by the user and kept in the app's local SQLite database. The user can export JSON or an optionally encrypted FBK backup through Android's file picker. A PIN protects access to the interface, not the database at rest. The application does not request the INTERNET permission. Notifications are optional local bill reminders. Before updating, make a complete backup. Install developer-signed updates over the existing installation; do not uninstall it to resolve a signature mismatch. Forecasts are estimates based on the entered data, not a financial guarantee.
