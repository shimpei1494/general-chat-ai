# 社内IdPでのログイン

`AUTH_MODE=oidc`にすると、社内IdPでログインします。実装はBetter Authの汎用OIDCの1つだけで、IdPは環境変数で切り替えます（[ADR 0002](adr/0002-login-with-oidc-only.md)）。

## 共通の設定

| 環境変数             | 内容                                                                                |
| -------------------- | ----------------------------------------------------------------------------------- |
| `APP_URL`            | 利用者が開くURL（例: `https://chat.example.co.jp`）                                 |
| `AUTH_SECRET`        | セッションの署名・トークンの暗号化に使う32文字以上の値（`openssl rand -base64 32`） |
| `OIDC_ISSUER`        | 発行者URL。`/.well-known/openid-configuration`を付けて設定を取りに行く              |
| `OIDC_CLIENT_ID`     | IdPに登録したアプリのクライアントID                                                 |
| `OIDC_CLIENT_SECRET` | クライアントシークレット                                                            |
| `OIDC_SCOPES`        | 既定は`openid,profile,email`                                                        |
| `OIDC_GROUPS_CLAIM`  | 所属グループが入るIDトークンのクレーム。既定は`groups`                              |
| `OIDC_PROVIDER_NAME` | ログインボタンに出す名前（例: `Microsoft`）                                         |
| `ADMIN_GROUPS`       | 管理者にするグループ（カンマ区切り）                                                |
| `ADMIN_EMAILS`       | 管理者にするメールアドレス（カンマ区切り。グループの準備前の初期セットアップ用）    |

IdPには次の2つを登録します。

- リダイレクトURI（コールバック）: `{APP_URL}/api/auth/callback/oidc`
- ログアウト後のリダイレクトURI: `{APP_URL}/login`

IdPはメールアドレスを返す必要があります。誰がログインできるかは、IdP側でこのアプリに割り当てたユーザー・グループで決めます。管理者の判定はログインのたびに行うため、IdPでグループから外すと次のログインから管理者でなくなります。

## ローカル（Keycloak）

```sh
docker compose --profile auth up -d --wait keycloak
```

`.env`で`AUTH_MODE=oidc`にし、`.env.example`のコメントにあるKeycloak用の値を有効にして`npm run dev`で起動します。検証用の社員は次の2人です（パスワードはどちらも`password`）。

| ユーザー | グループ              | 画面での扱い |
| -------- | --------------------- | ------------ |
| `alice`  | `chat-admins`,`staff` | 管理者       |
| `bob`    | `staff`               | 一般         |

Keycloakの管理画面は [http://localhost:8080](http://localhost:8080)（`admin` / `admin`）です。レルムの定義は`docker/keycloak/general-chat-ai-realm.json`で、コンテナを作り直すと初期状態に戻ります（ユーザーのsubjectも変わるため、アプリ側では別のユーザーになります）。

Keycloakの発行者URLは`localhost`なので、アプリはホストで動かします（Compose内の`web`からは同じURLで届きません）。

## Microsoft Entra ID

1. Entra管理センターの「アプリの登録」で新規登録し、プラットフォーム「Web」にリダイレクトURIを登録する。
2. 「証明書とシークレット」でクライアントシークレットを作る。
3. 「トークン構成」で「グループ要求を追加」し、IDトークンにセキュリティグループを入れる。
4. 「エンタープライズアプリケーション」で「割り当てが必要」をはいにし、使わせるユーザー・グループを割り当てる。

```sh
OIDC_ISSUER=https://login.microsoftonline.com/<テナントID>/v2.0
OIDC_CLIENT_ID=<アプリケーション（クライアント）ID>
OIDC_CLIENT_SECRET=<シークレットの値>
OIDC_PROVIDER_NAME=Microsoft
ADMIN_GROUPS=<管理者グループのオブジェクトID>
```

Entra IDの`groups`クレームにはグループ名ではなくオブジェクトIDが入ります。所属グループが200を超える利用者はクレームが省略されるため、その場合は「アプリケーションに割り当てられたグループ」だけを出す設定にするか、アプリロールを作って`OIDC_GROUPS_CLAIM=roles`にします。

## その他のIdP

| IdP              | `OIDC_ISSUER`                                                    | グループ                                                              |
| ---------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| Okta             | `https://<ドメイン>.okta.com`（カスタム認可サーバーならそのURL） | 「Groups claim」を設定し、`groups`で出す                              |
| Google Workspace | `https://accounts.google.com`                                    | IDトークンにグループが入らないため、`ADMIN_EMAILS`で管理者を決める    |
| Amazon Cognito   | `https://cognito-idp.<リージョン>.amazonaws.com/<プールID>`      | `OIDC_GROUPS_CLAIM=cognito:groups`                                    |
| Keycloak         | `https://<ホスト>/realms/<レルム>`                               | 「Group Membership」マッパーで`groups`を出す（Full group pathはオフ） |

## SAMLしか使えない場合

アプリはSAMLを直接扱いません。Amazon CognitoのユーザープールかKeycloakにSAMLのIdPを登録し、アプリからはそのCognito・KeycloakへOIDCでつなぎます。グループはSAMLの属性をCognito・Keycloak側でクレームに変換して渡します。
