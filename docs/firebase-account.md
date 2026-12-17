# Lanske account login

## Purpose

This document covers the registered-account layer introduced by web #203 on top of the Firebase Auth foundation from #202.

The account-management page is available at `/account`. The signed-in user entry point is `/mypage`, which shows a private Lanske account summary and provides the shell for later owner-event, profile-linking, and self-history sections. Lanske remains usable without an explicit login; account registration is optional.

Anonymous user account transition is implemented by web #204 and documented separately in [`firebase-account-transition.md`](./firebase-account-transition.md).

## Registered Lanske user document

A registered Lanske account uses the Firebase Auth UID as its internal identifier.

```text
users/{firebaseAuthUid}
  schemaVersion: 1
  createdAt: Timestamp
  plan: free | premium
  externalIdentityIds: Map<String, String> // optional
```

`plan` was added by web #220. New registered-account documents are created with `plan: free`; existing documents without the field are interpreted as `free`, so the initial Plan rollout does not require a migration. Plan is protected from ordinary client updates. See [`firebase-plan.md`](./firebase-plan.md).

`externalIdentityIds` was added by web #211 as an optional reverse-lookup pointer to currently approved external identity mappings. Existing user documents without this field remain valid.

Example:

```text
externalIdentityIds:
  tennisbear: tennisbear_899212
```

The active mapping itself is stored separately in `externalIdentityMappings`; the user-document field is not the identity source of truth. See [`firebase-external-identity.md`](./firebase-external-identity.md).

The Firebase UID is internal and is not intended to be exposed as a public user ID.

Provider-owned profile data such as email, Google display name, and profile image is not copied into the Firestore user document. Firebase Authentication remains the source for those values.

My Page may show the signed-in email as private account information, but provider `displayName` and `photoURL` are not treated as a Lanske profile name or avatar. A future Lanske profile must opt into its own profile data explicitly.

Anonymous Firebase users do not create `users/{uid}` documents.

## User document creation

After registered-account authentication succeeds, `FirestoreLanskeUserRepository.ensureUser()` ensures that the matching document exists.

- Existing documents keep their original `createdAt`, Plan, and optional `externalIdentityIds`; a missing Plan is interpreted as `free`.
- Missing documents are created with `schemaVersion = 1`, a server timestamp, and `plan: free`.
- If Firestore setup fails after Firebase Authentication succeeds, the Firebase account session is not rolled back. The account page can retry user-document setup.

This keeps authentication success separate from Firestore availability.

## Firestore Rules

`users/{uid}` is private account data.

- A registered account can read only its own document.
- Collection listing is denied.
- A registered account can create only its own document with the initial allowed fields; client-created Plan may only be `free` (or omitted for backward compatibility with an older deployed client).
- Anonymous users cannot read or create Lanske user documents.
- Arbitrary user-document update and delete remain denied, including changing `plan`; the admin Role does not grant Plan mutation rights.
- web #211 permits only the narrowly validated removal of an approved `externalIdentityIds` pointer as part of the same atomic unlink operation that removes the active mapping and records `unlinkedAt`.
- Adding/changing approved mapping pointers remains denied to ordinary users; admin-side approval is enabled only after the #198 admin-role foundation is implemented.

For an anonymous user upgraded by provider linking, the ID token may still report `anonymous` as the sign-in provider for the current authentication session. The rules therefore also accept a non-empty Firebase linked-identities map when deciding whether the user is now a registered account.

Event and team-schedule share permissions remain unchanged by the account work.

## Administrator role

The minimum administrator role introduced by web #216 is stored in Firebase
Authentication Custom Claims rather than in `users/{uid}`. Client-side role
lookup and Firestore Security Rules use the same `admin: true` claim while
keeping Plan, Entitlement, and resource Permission separate.

Initial role provisioning, removal, and token-refresh behavior are documented
in [`firebase-admin-role.md`](./firebase-admin-role.md).

## Email / Password

The account page supports:

- account creation with email and password
- email/password login
- password reset email
- logout

Enable the **Email/Password** sign-in provider in Firebase Console before testing these flows.

The UI performs only basic input validation. Firebase Authentication remains authoritative for password policy and authentication errors.

Firebase Authentication's email templates, custom sender domain, Reply-To, action URL, and actual delivery tests are documented in [`firebase-auth-email.md`](./firebase-auth-email.md). These settings are separate from the Web runtime `authDomain`.

## Google login

Google is the first federated provider implemented for the ver0.2.0 MVP.

- Web uses `signInWithPopup()`.
- Non-Web platforms use `signInWithProvider()`.
- Enable the **Google** provider in Firebase Console before testing.

For local Web verification, confirm that the local hostname is included in Firebase Authentication Authorized domains. Firebase Hosting domains are normally available to the project, while Codespaces forwarded hosts may require additional handling because their hostnames can change.

## Web Auth domain

The generated `firebase_options.dart` keeps the Firebase-managed `firebaseapp.com` Auth domain generated by FlutterFire.

For Web initialization, Lanske overrides only the runtime `authDomain` to `lanske.jp` with `FirebaseOptions.copyWith()`. This keeps the custom-domain choice outside the generated file so a later `flutterfire configure` does not silently revert the intended runtime setting.

The custom domain requires corresponding Firebase Authentication Authorized Domains and Google OAuth redirect configuration, including the Firebase Hosting Auth handler path under `lanske.jp`.

Google Auth Platform branding (public app name, logo, support contact, privacy and terms URLs) is configured in Google Cloud Console. The Google login handler (`/__/auth/handler`) is distinct from the email action handler (`/__/auth/action`); see [`firebase-auth-email.md`](./firebase-auth-email.md) for current production settings and the deferred action-URL issue #277.

## Anonymous account transition

When `/account` is opened with an anonymous Firebase session, the user can now attempt to link Email / Password or Google authentication to the anonymous user.

- If the credential is new, the provider is linked to the anonymous Firebase user and the UID is preserved.
- After a successful link, `users/{uid}` is ensured for the same UID.
- If the credential is already associated with another Firebase account, Lanske treats that as an expected ownership-migration collision.
- A collision does not sign in to the existing target account. The anonymous session and source UID remain active.
- Target-account identity and event ownership migration are intentionally deferred to #196, where both sides of the transfer can be authenticated safely.

See [`firebase-account-transition.md`](./firebase-account-transition.md) for the detailed boundary.

## My Page and restored account sessions

`/mypage` is the main signed-in account entry point. For a registered account it calls `ensureCurrentUser()` and shows the current private account summary, including email when available, Plan, and the Lanske user-document creation date.

My Page also shows a `🎾 ダブルス対戦表` area with a `作成した対戦表` section based on the authenticated account UID and `EventRepository.listByOwnerUid()`. This list is account ownership data, not the browser-local recently opened schedule history. The Firestore implementation uses an equality query on `event.ownerUid`; the current My Page loads the matching events and pages them ten at a time in the client. Ownership transfer therefore moves an event to the target account's list when its `ownerUid` is updated.

Signed-out and Anonymous sessions can open My Page, but no Lanske user document is created for them. Instead, the page links to `/account` for login or Anonymous-to-account transition.

`/account` remains responsible for login, account creation, Anonymous account transition, ownership-transfer recovery, logout, and related account-management operations. When opened with an already restored registered Firebase session, it also calls `ensureCurrentUser()` so a missing `users/{uid}` document can be created or repaired.

## Additional providers

The ver0.2.0 MVP uses Email / Password and Google.

Apple, X, Facebook, Yahoo! JAPAN, and Instagram were reviewed separately and are not being added at this stage. The need for additional providers can be revisited during the later authentication branding / mail work or when actual usage produces a concrete demand.
