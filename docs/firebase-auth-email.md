# Firebase Authentication 認証メール・Google認証ブランド運用メモ

更新日: 2026-12-17 / 対象: Web #207

## 目的・管理範囲

Lanske（らんすけ）の認証メールと Google ログインに関する公開設定、検証結果、再設定時の注意事項を記録する。

- Firebase Authentication が送信する認証メールと、運営者が Gmail から返信する通常の問い合わせメールは別の仕組み。
- Google Workspace、独自 SMTP、独自ドメインの受信 mailbox は導入しない。
- DNS レコードの具体的な VALUE はここで重複管理しない。DNS 管理画面・Firebase Console・Google Cloud Console の最新設定を正本とする。
- API キー、認証コード、検証トークン、秘密情報は記載しない。

## Firebase Authentication: 認証メール

管理先: Firebase Console → Authentication → Templates（テンプレート）

| 項目 | 2026-12-17 時点の設定・方針 |
| --- | --- |
| Firebase project | `lanske-srp` |
| テンプレート言語 | 日本語 |
| 公開名 / %APP_NAME% | `Lanske（らんすけ）` |
| 送信者名 | `Lanske（らんすけ）` |
| 送信元 | `noreply@lanske.jp` |
| Reply-To | `srp.lanske+auth@gmail.com` |
| 送信方式 | Firebase Authentication 標準送信、SMTP カスタマイズなし |
| 本文 | Firebase 提供の標準テンプレートを基本とする。Console で編集可能な範囲はテンプレートによって異なる |
| 現行で実動作を確認したフロー | パスワード再設定 |

メールアドレス確認・メールアドレス変更・多要素認証通知のテンプレートも Console で存在を確認済み。現行 UI で利用していないフローまで一括して動作保証するものではない。

公開名は Google Auth Platform のブランディング設定とも関連する。送信者名を更新するだけでは `%APP_NAME%` が更新されないことがあり、当初はメール内に `project-635072049481` が表示された。Google Auth Platform 側のアプリ名を更新後、再送信メールの件名・本文・署名で `Lanske（らんすけ）` となったことを確認した。

`srp.lanske+auth@gmail.com` は通常問い合わせ用 `srp.lanske@gmail.com` と同じ Gmail アカウントに届くプラスアドレス。フィルタによる識別を想定する。返信先の設定は認証メールの送信元とは別。

### アクション URL と既知の制約

- Google ログインの OAuth ハンドラ: `https://lanske.jp/__/auth/handler`
- 現在の認証メールのアクションリンク: `https://lanske-srp.firebaseapp.com/__/auth/action`
- 目標のカスタムメールアクション URL: `https://lanske.jp/__/auth/action`

Google ログインの `handler` とメールアクションの `action` は別の経路であり、Web `authDomain=lanske.jp` がメール本文のリンク先を自動変更するわけではない。

2026-12-14 / 12-17 の設定確認で、メールアクション URL を `lanske.jp` 側に保存しようとすると Firebase Console が以下を返した。

```text
HTTP 400 / INVALID_ARGUMENT
EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED
```

変更後も Console の設定表示と実際の再設定メールは `lanske-srp.firebaseapp.com` のまま。標準 URL での動作は正常に確認できたため、現状は維持する。再調査・独自ドメイン化は **#277** に分離する。独自ハンドラや独自メール送信基盤は本件で追加しない。

## Google Auth Platform: ブランディング

管理先: Google Cloud Console → Google Auth Platform → ブランディング

| 項目 | 設定・確認結果 |
| --- | --- |
| アプリ名 | `Lanske（らんすけ）` |
| ロゴ | Lanske アイコンを設定、Google ログイン画面で表示確認 |
| ホームページ | `https://lanske.jp/` |
| プライバシーポリシー | `https://lanske.jp/privacy/` |
| 利用規約 | `https://lanske.jp/terms/` |
| ユーザーサポートメール | `srplanske@gmail.com` |
| デベロッパー連絡先 | `srp.lanske@gmail.com`（設定変更時は Console を正本として再確認） |
| 承認済みドメイン | `lanske.jp`、Firebase で使用するドメイン |
| ステータス | ブランド検証・公開済み、Googleログインの画面で表示を確認 |

`srplanske@gmail.com` と `srp.lanske@gmail.com` は個人向け Gmail のドットの扱いにより同じアカウントに配信されるが、Google Auth Platform の選択欄では Google アカウントの表記が使用される。

ユーザーサポートメールを選択する際、運営用 Google アカウントに一時的に IAM 編集者ロールを付与して設定した。設定後は **参照者（Browser）** に縮小し、運営用アカウントからブランディング設定画面へのアクセスには追加権限が必要となった。一方、管理側アカウントから確認したサポートメール設定は維持されていた。運営用メールアカウントに常時 Editor 権限を与えない。

Googleログインの同意画面で表示された共有情報は「名前とプロフィール写真」「メールアドレス」。通常の Google 認証の範囲であり、追加の機密スコープは画面上では確認されなかった。Firebase provider 由来の `displayName` / `photoURL` を Lanske の公開プロフィールとして自動保存しない方針は `firebase-account.md` を参照。

## DNS: 用途と確認場所

DNS の設定値は、各サービスの要求値・DNS 管理画面の現在値を確認する。以下は 2026-12-17 に共有された管理画面上のレコード名と用途の整理。VALUE の全文・完全な認証状況は、この一覧だけで検証したものではない。

| レコード・ホスト | 主な用途 |
| --- | --- |
| `lanske.jp` NS（4件） | 権威 DNS の委任 |
| `@` A | Firebase Hosting の Web サイト公開 |
| `api.lanske.jp` A | Core API |
| `www.lanske.jp` CNAME | Firebase Hosting の `www` 転送 |
| `@` TXT `hosting-site=...` | Firebase Hosting のドメイン検証 |
| `@` TXT `firebase=...` | Firebase に関係するドメイン検証 |
| `@` TXT `google-site-verification=...` | Google Search Console のドメイン所有権確認 |
| `lanske.jp` TXT `v=spf1...` | Firebase認証メール送信のSPF |
| `firebase1._domainkey.lanske.jp` CNAME | 認証メールのDKIM設定 |
| `firebase2._domainkey.lanske.jp` CNAME | 認証メールのDKIM設定 |

- Search Console で `lanske.jp` の所有権を確認済み。
- Firebase Authentication のメール送信元ドメインカスタマイズを設定し、実メールの From が `noreply@lanske.jp` であることを確認済み。
- SPF はホストごとに有効な `v=spf1` TXT を重複作成しない。送信サービスの追加時は既存値との統合を検討する。
- レコード削除・変更前に、Hosting / Core API / Search Console / 認証メールへの影響を確認する。
- 過去のレコード一覧は現在の設定値を保証しない。DNS 変更時は Console の指示と現在の公開DNS応答を確認する。

Hosting用の構成・デプロイ手順は `firebase-hosting-deploy.md` を参照。

## 2026-12 実動作確認

- [x] Firebase Authentication 標準メールを日本語で受信
- [x] `Lanske（らんすけ）` の送信者名・件名・本文・署名への反映を再送信で確認
- [x] `noreply@lanske.jp` からの送信、`srp.lanske+auth@gmail.com` の Reply-To を確認
- [x] パスワード再設定リンクから新パスワードを設定し、新パスワードでログイン
- [x] Google OAuth のアプリ名・ロゴ・共有情報・ポリシー・規約リンクを表示確認
- [x] Google ログインを実施、Google からデータ共有通知メールを受信
- [x] Google Auth Platform のユーザーサポートメール設定とブランディングの公開を確認
- [x] 標準アクション URL が引き続き使用されることを実メールで確認
- [ ] 別のメールサービスでの網羅的な到達性検証（必要になった時点で実施）
- [ ] カスタムアクション URL の適用（後続 #277）

## 引き継ぎ

- **#268**: 問い合わせフォーム、サポート・FAQ。認証メールが届かない場合の案内では、From `noreply@lanske.jp` とメール受信設定、フォームへの連絡導線を扱う。
- **#277**: Firebase認証メールのカスタムアクションURL変更。
- **#209**: 実環境認証の横断確認。ここでのパスワード再設定・Googleログイン結果を参考にする。
- **#255**: 公開文書・URL・アカウント導線のリリース前確認。
