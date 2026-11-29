# 社内ログインはOIDCだけにし、管理者はログインのたびにIdPのグループで決める

社内IdPでのログインは、Better Authの汎用OIDC（genericOAuth）による実装を1つだけ持つ。Entra ID・Okta・Google Workspace・Cognito・Keycloakは、どれも発行者URL（`OIDC_ISSUER`）とクライアントID・シークレットを変えるだけで使い、IdPごとの専用コードは書かない。ローカルではDocker ComposeのKeycloakで確かめる。SAMLしか出せない会社では、CognitoかKeycloakでSAMLをOIDCへ橋渡しし、アプリ側はOIDCのままにする。

管理者は、IDトークンのグループのクレーム（既定は`groups`、`OIDC_GROUPS_CLAIM`で変更）に`ADMIN_GROUPS`のどれかが含まれるか、メールアドレスが`ADMIN_EMAILS`にあれば管理者とする。判定はリクエストごとに、最後のログインで受け取ったIDトークンから行い、DBには管理者フラグを保存しない。IdPでグループから外せば、次のログインから管理者でなくなる。利用者の制限（誰がログインできるか）はIdP側のアプリ割り当てで行い、アプリには許可リストを持たない。

ログイン状態はBetter AuthのDBセッション（`auth_*`テーブル、既存のPostgreSQL）に置く。会話の持ち主である`users`とは別のテーブルにし、IdPのsubjectを`users.external_id`（`oidc:<subject>`）でつなぐ。認証ライブラリを替えても会話の持ち主は変わらない。

## 検討した選択肢

- **IdPごとの専用プロバイダー（Microsoft・Googleなど）を並べる**: 設定項目は少し減るが、IdPが増えるたびにコードと設定画面が増える。テンプレートとして「どのIdPでも同じ手順」の方が導入しやすい。
- **アプリでSAMLを直接扱う**: SAMLしか使えない会社は少なく、署名検証やメタデータ管理の負担が大きい。必要になったらBetter AuthのSSOプラグインで追加できる。
- **管理者フラグをDBに保存する**: 管理画面で付け外しできるが、IdPと二重管理になり、退職・異動時に外し忘れる。初期セットアップの抜け道として`ADMIN_EMAILS`だけ残した。
- **セッションをJWTのCookieだけで持つ**: DBを読まずに済むが、ログアウトや強制失効ができない。社内向けでは失効できる方を優先した。

## 影響

- グループをIDトークンに入れる設定がIdP側に必要（Entra IDは「グループ要求」、Keycloakは「Group Membership」マッパー）。Entra IDではグループ名ではなくオブジェクトIDが入るため、`ADMIN_GROUPS`にはIDを書く。
- IdPはメールアドレスを返す必要がある（Better Authの要件）。
