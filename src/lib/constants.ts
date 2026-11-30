// localStorage keys
export const LS_GOOGLE_TOKEN = "google_access_token";
export const LS_GOOGLE_TOKEN_EXPIRY = "google_access_token_expires_at";
export const LS_GOOGLE_REFRESH = "google_refresh_token";
export const LS_CACHED_USER = "cached_user";
export const LS_CACHED_HOUSEHOLD = "cached_household_id";
export const LS_CACHED_INVITE = "cached_invite_code";
export const LS_CACHED_IS_OWNER = "cached_is_owner";
export const LS_GACHA_HISTORY = "gacha_history";
/** 献立の「空いてそうな日」の自動判定を出すか。既定は出さない。 */
export const LS_MEAL_AUTO_DETECT = "meal_auto_detect";
// 設定で非表示にしたタブの id（端末ごと）
export const LS_HIDDEN_TABS = "hidden_tabs";
export const LS_SPLIT_CLOSING_DAY = "split_closing_day";
export const LS_SPLIT_RATIO = "split_ratio";
// ホームの「Google カレンダーを連携」の案内を「あとで」で閉じたか
export const LS_CALENDAR_PROMPT_DISMISSED = "calendar_prompt_dismissed";
export const LS_CAL_CACHE_PREFIX = "cal_cache_";
export const LS_ENTITLED_CACHE = "entitled";
// 初回登録で招待コードを入れたが未加入だった人の、加入後に参加する世帯のコード
export const LS_PENDING_JOIN = "pending_join_code";
export const LS_CACHED_MEMBER_COUNT = "cached_member_count";
// 「今日の家事」のローカル通知の設定（端末ごと。世帯では共有しない）
export const LS_CHORE_NOTIFY = "chore_notify";

// iOS アプリのログインの戻り先。Safari から アプリに戻すためのカスタムスキーム。
// Xcode の Info.plist（URL Types）と、Supabase の Redirect URLs の両方に
// 同じ値を登録しておくこと。どちらか欠けると戻ってこられない。
export const NATIVE_AUTH_REDIRECT = "com.keikato.homeapp://auth/callback";

// OAuth
export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

// 課金
// 課金機能そのものを出すかどうか。NEXT_PUBLIC_BILLING_ENABLED=true のときだけ有効。
//
// 初回リリースは課金なしで出す。そのとき購入ボタンを残すと、押しても何も買えない
// 状態になり Guideline 2.1（機能しないUI）で差し戻される。フラグが false の間は
// 設定の premium 欄もペイウォールも描画せず、RevenueCat の初期化も行わない。
//
// レシピと献立のタブは household_entitled() が false のまま＝全員に出ない。
// 課金を実装するときは、このフラグを true にして再デプロイする。
export const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";

// 2人で使う場合の課金切れの扱い。利用規約「5. 有料プラン」と同じ内容を、
// 購入画面と設定にも出す（src/lib/server/lapseExit.ts が実際にこの通りに動く）。
export const PAIR_LAPSE_NOTICE =
  "相手の課金状態が切れたら解散します。データは残り、相手が再び加入して戻る申請を出し、承認すると元どおり再開します。";

// RevenueCat ダッシュボードの Entitlement の識別子。ここを変えるなら向こうも変える。
// 初期設定のときに RevenueCat が自動で作った名前。識別子は後から変えられないので、
// こちらを合わせてある。
export const RC_ENTITLEMENT_ID = "imbrex_pro";
// 課金しないと使えないタブ。BottomTabBar と page.tsx の両方がこれを見る。
export const PREMIUM_TABS = ["cook", "recipe"] as const;
// 1人世帯では成立しないタブ（割り勘は him/her の2人前提）。
export const PAIR_ONLY_TABS = ["split"] as const;
// 設定で出し入れできるタブ。ホームは開いたときの画面なので、いつも出す。
export const HIDEABLE_TABS = [
  { id: "calendar", label: "予定" },
  { id: "cook", label: "献立" },
  { id: "shopping", label: "買い物" },
  { id: "split", label: "割り勘" },
  { id: "recipe", label: "レシピ" },
] as const;
// 審査・サポート用の公開ページ。App Store Connect には
// https://<デプロイ先>/terms · /privacy という絶対URLで登録する。
export const TERMS_URL = "/terms";
export const PRIVACY_URL = "/privacy";
// iOS のサブスク管理画面（解約はここからしかできない、と案内する必要がある）
export const MANAGE_SUBSCRIPTION_URL = "https://apps.apple.com/account/subscriptions";

// App Store でのこのアプリの ID（App Store Connect の「App 情報 → Apple ID」の数字）。
// 紹介の特典のオファーコードを、App Store の引き換え画面で開くのに使う。空にすると
// コードだけを見せて、App Store で手入力してもらう。
export const APP_STORE_APP_ID = "6811777757";

/** App Store のアプリのページ（紹介コードの共有に付ける） */
export const APP_STORE_URL = `https://apps.apple.com/jp/app/id${APP_STORE_APP_ID}`;

/** オファーコードの引き換え画面の URL。ID が未設定なら null */
export function offerCodeRedeemUrl(code: string): string | null {
  if (!APP_STORE_APP_ID) return null;
  return `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_APP_ID}&code=${encodeURIComponent(code)}`;
}
