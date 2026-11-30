# App Store 提出の入力シート（バージョン 1.0）

App Store Connect の画面に出てくる順に並べてある。上から順にコピペしていけば提出まで終わる。
文章の元は `docs/app-store-listing.md`。機能や料金を変えたら、両方を直すこと。

用意してある画像（このリポジトリの中）:

| ファイル | 使う場所 |
|---|---|
| `docs/app-store-assets/screenshots/01-chores.png` 〜 `06-cook.png` | ① バージョンのスクリーンショット（iPhone 6.9インチ）。1枚目が検索結果に出るので、一番の売り（家事の分担）を先頭にしている |
| `docs/app-store-assets/screenshots-6.3/01-chores.png` 〜 `06-cook.png` | iPhone 6.1/6.3インチの枠（1206×2622）。枠が必須になっていたら入れる |
| `docs/app-store-assets/subscription-review.png` | ⑧ サブスクの審査用スクリーンショット |

スクリーンショットは見本のデータで撮ったもの（人名・予定・金額はすべて架空）。
1320×2868（6.9インチの実寸）。1290×2796 は「File dimensions are invalid」で弾かれた（2026-11-30）。6.5インチ以下は Apple が縮小して使うので不要。

---

## ① バージョン 1.0 のページ（Distribution → iOS App → 1.0）

### スクリーンショット
**iPhone 6.9インチディスプレイ**に、`01` から `06` の順でドラッグする。

> **iPad の枠も「必須」になっている場合**は、アプリが iPad 対応でビルドされている。
> 知らせてくれれば iPad 用（2064×2752）も作る。

### プロモーションテキスト
```
家事の分担、不公平になっていませんか？やった人がチェックするだけで、今月の分担がふたりで見えるようになります。予定・買い物・献立・割り勘もまとめて1つのアプリに。はじめての方は1か月無料。
```

### このバージョンの新機能（1.1 から出る欄）
```
・家事の分担を「今月の割合」で見えるように。家事ごとに重さ（軽い・普通・重い）も選べます
・2週ごと・毎月の家事、よくやる家事をまとめて追加できる「セット」に対応
・カレンダーに1年分の行事を並べる「year」を追加
・レシピの画面を見やすく作り直し、写真をピンチで拡大できるように
・最初の設定をスライド形式に。紹介コードで1か月分の無料期間が付くように
・設定画面を見やすく整理
・Apple でのサインインに対応
```

### 概要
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

1人でも使えます。あとから招待コードを相手に渡し、届いた参加の申請を承認すれば、2人用に切り替わります。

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

### キーワード
```
カップル,二人暮らし,新婚,家計,精算,当番,カレンダー,スケジュール,献立,レシピ,家族,共働き,シェア,タスク,ToDo,記念日,パートナー,生活費,同居,恋人,ルーティン
```

### サポート URL
```
https://imbrex.app/about
```

### マーケティング URL
```
https://imbrex.app/about
```

### バージョン
```
1.0
```

### 著作権
```
2026 keiichiro kato
```

### ビルド
「ビルドを追加」→ **Build 5**（またはそれ以降の最新）を選ぶ。

### App 内課金とサブスクリプション ⚠️ 忘れると落ちる
「App 内課金またはサブスクリプションを選択」→ **Premium Monthly**（`com.keikato.homeapp.premium.month`）にチェック。

### App Review に関する情報

| 欄 | 入れるもの |
|---|---|
| サインインが必要 | **チェックを入れる** |
| ユーザー名 | `imbrextest@gmail.com` |
| パスワード | imbrextest の**新しいパスワード**（提出前に変えておく。前のものは Google に平文で送っているため） |
| 連絡先（姓・名・電話・メール） | 自分の連絡先。審査で問題があったときに Apple から連絡が来る |

**メモ**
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
5. Two-person features (shared view, expense splitting) appear after a second subscribed account requests to join with the invite code shown in Settings → household, and the first account approves the request (Home or Settings → household).

Account deletion: Settings → bottom of the page → "アカウントを削除". It is available whether or not the user is subscribed.
```

### バージョンのリリース
**「このバージョンを手動でリリースする」**を選ぶ。承認されたあと、公開のタイミングを自分で決められる。

---

## ② App 情報（左メニュー「App 情報」）

| 欄 | 入れるもの |
|---|---|
| 名前 | `Imbrex：ふたりの家事分担・予定共有` |
| サブタイトル（30文字以内） | `同棲・夫婦の買い物リストと割り勘も1つに` |
| カテゴリ（プライマリ） | **ライフスタイル** |
| カテゴリ（セカンダリ） | **仕事効率化** |
| コンテンツ配信権 | 「サードパーティのコンテンツを含む／表示する」→ **いいえ**（取り込んだレシピは利用者が自分で入れたもの） |

### 年齢制限（「年齢制限」の編集）
すべて **なし／いいえ** で答えると **4+** になる。迷いやすいところ:

| 質問 | 答え | 理由 |
|---|---|---|
| ユーザー生成コンテンツ・他人とのやり取り | いいえ | 入力は世帯の2人の間だけ。不特定の人とは共有しない |
| 制限なしの Web アクセス | いいえ | レシピの元ページを Safari で開くリンクがあるだけで、アプリ内ブラウザは無い |
| ペアレンタルコントロール・年齢確認 | いいえ | |
| 広告 | いいえ | |

---

## ③ 価格および配信状況（左メニュー）

| 欄 | 入れるもの |
|---|---|
| 価格 | **無料（0円）**（課金はサブスクで行う） |
| 配信状況 | **日本のみ** |

---

## ④ App のプライバシー（左メニュー）

| 欄 | 入れるもの |
|---|---|
| プライバシーポリシー URL | `https://imbrex.app/privacy` |
| データの収集 | 「**はい、このAppからデータを収集します**」 |

次の7つにチェックし、それぞれ **「Appの機能」**・**「トラッキングに使用しない」** と答える。

| 種類 | ユーザーに紐づく |
|---|---|
| 連絡先情報 → 名前 | はい |
| 連絡先情報 → メールアドレス | はい |
| ユーザコンテンツ → 写真またはビデオ | はい |
| ユーザコンテンツ → その他のユーザコンテンツ | はい |
| 識別子 → ユーザID | はい |
| 購入 → 購入履歴 | はい |
| 位置情報 → おおよその場所 | **いいえ**（天気の表示にだけ使い、保存しない） |

最後に右上の **「公開」** を押す（押さないと提出できない）。

---

## ⑤ サブスクリプション（左メニュー「サブスクリプション」→ Imbrex Premium → Premium Monthly）

| 欄 | 入れるもの |
|---|---|
| 審査に関する情報 → スクリーンショット | `docs/app-store-assets/subscription-review.png` |
| 審査メモ | 下の文 |

```
Open Settings > premium > "プランを見る" (or sign in with a new account) to see the purchase screen.
1-month free trial, then JPY 300/month. All features require this subscription.
Test account details are in the App Review Information of the app version.
```

商品のページで **「審査へ追加」は押さない**。①のバージョンのページで追加すれば、アプリと一緒に審査に出る。

---

## ⑥ 提出

1. ①のページの右上 **「審査用に追加」** → **「審査へ提出」**
2. 輸出コンプライアンスを聞かれたら、**「標準の暗号化（HTTPS）のみ」**（どれにも該当しない）を選ぶ
3. 状態が **「審査待ち」** になれば完了。結果は通常1〜3日でメールが来る

### 提出前の最終確認
- [ ] Apple でのログインが通る（「Sign Up Not Completed」が直っている）
- [ ] ログイン画面の「SIGN-IN LOG」を消したビルドが imbrex.app に出ている
- [ ] imbrextest のパスワードを変えて、①のパスワード欄に新しいものを入れた
- [ ] imbrextest に付与がある（`select public.member_premium_source(id) from auth.users where email = 'imbrextest@gmail.com';` が `grant`）
- [ ] 契約・口座・税金がすべて Active
