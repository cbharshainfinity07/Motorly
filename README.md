# Motorly

Motorly is an offline car maintenance log for iOS and Android. Track service, mileage, and expenses across multiple vehicles, keep bills and photos with their records, and follow up on recurring problems with Drive Recheck. Your records live on your phone.

## Screenshots

<img src="docs/screenshots/garage.png" width="305" alt="Motorly garage with odometer, quick actions and upcoming maintenance"> <img src="docs/screenshots/welcome.png" width="305" alt="Motorly welcome screen with a summary of its offline features">

Screens shown with demo data from the React Native Web preview.

## Included

- Multiple vehicles with a garage switcher and odometer tracking
- Service, fuel, expense, repair, tyre, battery, insurance, registration and document records
- Date and mileage reminders with local notifications
- An optional weekly prompt to update mileage
- Drive Recheck for following up on intermittent problems and sharing notes with a mechanic
- Calendar timeline, search, category filters and ownership-cost summaries
- Local photo/document attachments
- Device-file JSON backup and restore, including photos and documents
- System/light/dark themes
- Face ID / biometric lock with PIN fallback

## Getting started

Use Node.js 24 and npm.

```bash
npm ci
npm start
```

Use an Expo development build for the full notifications, biometrics, document storage, and SQLite experience. iOS native builds require macOS/Xcode; Android builds can be produced with EAS or a local Android SDK.

## Checks

```bash
npm run typecheck
npx expo export --platform all --output-dir dist
```

GitHub Actions runs both checks on pushes and pull requests. The Expo export verifies JS bundling. Test native features on physical devices before a release.

## Android APK

Build an installable APK with the `android-apk` EAS profile. This requires Expo sign-in and Android signing credentials.

```bash
npx eas-cli build --platform android --profile android-apk
```

## Data model

The database is `motorly.db` with WAL journaling and foreign keys. Motorly has no account or cloud sync. Native builds disable Android automatic backup and request iOS backup exclusion for the app’s Documents directory. Manual backups contain vehicles, records, reminders, Drive Rechecks, and attachment contents. They're unencrypted JSON files and currently support up to 32 MB of attachments per export. The user chooses the export destination.

Mileage alerts are evaluated when a reading is saved. Date alerts use the system’s local notification scheduler. Both require device notification permission.

## Production notes

Verify permissions, backup round trips, local notifications, and app lock on iOS and Android devices before signing a release.
