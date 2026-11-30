# App Store Connect に入れる文章（2026-11-30 時点・バージョン 1.1）

画面の順に並べた入力シートは `docs/app-store-submit.md`。

アプリの中身と食い違うと差し戻されるので、**機能や料金を変えたらここも直すこと**。
利用規約（`/terms`）・プライバシーポリシー（`/privacy`）・/about と内容を揃えてある。

## 名前・サブタイトル（App 情報。検索に一番効く）

| 欄 | 値 | 文字数 |
|---|---|---|
| 名前（30文字以内） | `Imbrex` | 6 |
| サブタイトル（30文字以内） | `同棲・夫婦の家事分担、予定、割り勘を共有` | 20 |

名前は飾らず `Imbrex` だけにする（運営者の判断・2026-11-30）。検索に効く語はサブタイトルとキーワードに寄せた。

検索の語は、名前・サブタイトル・キーワードを合わせて拾われる。**同じ語を2か所に入れても効かない**ので、
サブタイトルにある語（同棲・夫婦・家事・分担・予定・割り勘・共有）は
キーワードに入れていない。

## このバージョンの新機能（1.1）

```
・家事の分担を「今月の割合」で見えるように。家事ごとに重さ（軽い・普通・重い）も選べます
・2週ごと・毎月の家事、よくやる家事をまとめて追加できる「セット」に対応
・カレンダーに1年分の行事を並べる「year」を追加
・レシピの画面を見やすく作り直し、写真をピンチで拡大できるように
・最初の設定をスライド形式に。紹介コードで1か月分の無料期間が付くように
・設定画面を見やすく整理
・Apple でのサインインに対応
```

## 概要（説明文）

```
家事の分担、なんとなく不公平になっていませんか？
Imbrex（インブレックス）は、同棲中のカップルや夫婦のための、家事と暮らしの共有アプリです。

■ 家事の分担を見える化
・毎週・2週ごと・毎月の家事を登録。その日の家事がホームに並びます
・やった人がチェックするだけで、今月の分担（割合）がふたりで見えます
・家事ごとに「軽い・普通・重い」を選べるので、手間の差も反映されます
・チェックし忘れた家事は翌日に赤字で持ち越し。時刻を決めて通知も受け取れます
・「自炊＝買い出し・調理・片付け」のように、よくやる組み合わせをセットでまとめて追加

■ ふたりの予定をひとつに
・2人の Google カレンダーを並べて、どちらがいつ空いているかひと目でわかります
・記念日・ライブ・帰省・セールの時期など、1年分の行事を一覧に

■ 買い物・献立・レシピ
・買うものを2人で共有。自分だけのメモも置けます
・その日の昼と夜に何を食べるかを共有
・レシピは URL を貼るか写真を撮って取り込み。作った回数も残ります

■ 割り勘・生活費の精算
・立て替え・光熱費・カードの請求を記録して、締め日ごとに精算額を自動で計算

1人でも使えます。あとからペアコードを相手に渡し、届いた参加の申請を承認すれば、2人用に切り替わります。

【料金】
すべての機能を、月額300円（税込）でご利用いただけます。
はじめての方は最初の1か月が無料です。無料期間が終わると自動的に月額300円の有料プランに移行し、
無料期間の終了24時間前までに解約すれば料金はかかりません。
2人で使う場合は、2人ともの加入が必要です。
ほかのカップルから紹介コードをもらった方は、最初の設定でコードを入れて加入すると、1か月分の無料期間がさらに付きます。
解約は iPhone の「設定 → Apple ID → サブスクリプション」からいつでも行えます。

【プライバシー】
Google カレンダーは読み取り専用で、予定をサーバーに保存することはありません。
写真は非公開で保存され、見られるのはご本人と、一緒に使っているお相手だけです。

利用規約: https://imbrex.app/terms
プライバシーポリシー: https://imbrex.app/privacy
```

## プロモーションテキスト（170文字以内・審査なしで変えられる。検索には効かない）

```
家事の分担、不公平になっていませんか？やった人がチェックするだけで、今月の分担がふたりで見えるようになります。予定・買い物・献立・割り勘もまとめて1つのアプリに。はじめての方は1か月無料。
```

## キーワード（100文字以内・93文字）

```
カップル,二人暮らし,新婚,買い物リスト,献立,レシピ,カレンダー,スケジュール,家計,精算,当番,家族,共働き,シェア,タスク,ToDo,記念日,パートナー,生活費,同居,恋人,ふたり
```

## URL

| 項目 | 値 |
|---|---|
| サポートURL | `https://imbrex.app/about` |
| マーケティングURL | `https://imbrex.app/about` |
| プライバシーポリシーURL | `https://imbrex.app/privacy` |
| 利用規約（EULA） | Apple 標準の EULA のまま。概要文の末尾に `/terms` を載せる（サブスクのあるアプリは必須） |

## サブスクリプション商品

| 項目 | 値 |
|---|---|
| 参照名 | Premium Monthly |
| 製品ID | `com.keikato.homeapp.premium.month` |
| 期間 | 1か月 |
| ファミリー共有 | **オフ**（一度オンにすると戻せない。`…premium.monthly` はこれで作り直しになり、同じ ID は二度と使えない） |
| 価格 | 300円 |
| 導入オファー | 無料・1か月・日本 |
| 表示名（日本語） | Imbrex プレミアム |
| 説明（日本語） | 予定・家事・買い物・献立・割り勘のすべての機能が使えます |
| 審査用スクリーンショット | `docs/app-store-assets/subscription-review.png`（加入前の人がログイン直後に見る購入画面） |

**バージョンのページで、この商品を「App内課金とサブスクリプション」に追加してから提出すること。**
忘れると商品が審査に出ず、購入画面が空のまま審査されて落ちる。

## App のプライバシー

「データを収集する」→ 次の6つ。すべて「トラッキングに使用しない」「目的: Appの機能」。

| 種類 | ユーザーに紐づく | 中身 |
|---|---|---|
| 連絡先情報 → 名前 | はい | 表示名 |
| 連絡先情報 → メールアドレス | はい | ログインに使ったアカウント |
| ユーザコンテンツ → 写真またはビデオ | はい | レシピに付けた写真（非公開で保存） |
| ユーザコンテンツ → その他のユーザコンテンツ | はい | 予定・家事・買い物・献立・レシピ・割り勘の入力 |
| 識別子 → ユーザID | はい | アカウントの ID（RevenueCat にも送る） |
| 購入 → 購入履歴 | はい | 加入の有無・商品・有効期限 |
| 位置情報 → おおよその位置情報 | **いいえ** | 接続元から推定。天気の表示にだけ使い、保存しない |

申告しないもの:
- Google カレンダーの予定 … サーバーに保存せず、表示のたびに取りに行くだけ
- レシピ取り込みで Anthropic に送るページの内容・写真 … 読み取りに使うだけで保存されない

## 審査メモ（App Review に関する情報）

「サインインが必要」にチェックし、ユーザー名 `imbrextest@gmail.com` と、そのアカウントの
**現在のパスワード**を入れる。このアカウントには運営の付与（`grant_premium`）で
すべての機能が使える状態にしてある。メモ欄:

```
Imbrex is a household-sharing app for one or two people living together. The UI is in Japanese.

Sign-in: tap "Sign in with Google" and use the demo account above. "Sign in with Apple" works with any Apple ID.

Subscription: all features require the "Imbrex プレミアム" auto-renewable subscription (JPY 300 per month, with a one-month free trial for new subscribers). The demo account has complimentary access, so every feature is available without purchasing.
To see the purchase flow, sign in with Apple using a different Apple ID. A short first-time setup follows: tap "はじめる", choose "1人で使う", enter a display name, then tap "持っていない" on the referral code step (referral codes are optional and only shown during first-time setup). The subscription screen then appears, showing the price, trial terms, Restore Purchases, Terms of Use and Privacy Policy. It is also reachable from Settings → premium.

After signing in with the demo account:
1. Home shows today's chores, shared to-dos and the weather.
2. Calendar shows the demo account's Google Calendar events (read-only, calendar.readonly; this app has passed Google's OAuth verification). Accounts that signed in with Apple can connect Google Calendar from the prompt on Home ("連携する").
3. Recipes: add a recipe by pasting a recipe page URL or taking a photo.
4. Chore reminders: Settings → notification. Local notifications only; no push server.
5. Two-person features (shared view, expense splitting) appear after a second subscribed account requests to join with the pair code (ペアコード) shown in Settings → household, and the first account approves the request (Home or Settings → household).

Account deletion: Settings → bottom of the page → "アカウントを削除". It is available whether or not the user is subscribed.
```

## 決めたこと（提出に関係するもの）

- 配信は日本のみ
- 特定商取引法に基づく表記のページは置かない（2026-10-28 決定）
