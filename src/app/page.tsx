"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useCalendarStore } from "@/store/calendarStore";
import { useSubscriptionStore } from "@/store/subscriptionStore";
import { AuthGate } from "@/components/auth/AuthGate";
import { Onboarding, type OnboardingStep } from "@/components/onboarding/Onboarding";
import { useReferralStore, isOnboarding, setOnboarding } from "@/store/referralStore";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { HomeTab } from "@/components/home/HomeTab";
import { ShoppingTab } from "@/components/shopping/ShoppingTab";
import { CalendarTab } from "@/components/calendar/CalendarTab";
import { RecipeTab } from "@/components/recipe/RecipeTab";
import { CookTab } from "@/components/cook/CookTab";
import { SplitTab } from "@/components/split/SplitTab";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { PaywallModal } from "@/components/paywall/PaywallModal";
import { LockedScreen } from "@/components/paywall/LockedScreen";
import { PREMIUM_TABS, PAIR_ONLY_TABS, BILLING_ENABLED } from "@/lib/constants";
import { initDeepLinkAuth, isNativeApp } from "@/lib/nativeAuth";
import { hydratePrefs, usePrefsStore } from "@/store/prefsStore";
import { getPendingJoin, clearPendingJoin, completePendingJoin } from "@/lib/pendingJoin";
import { reloadAfterMembershipChange } from "@/lib/joinRequests";
import { notificationsAvailable, notificationPermission, setChoreNotifyEnabled } from "@/lib/notifications";
import { useTodoStore } from "@/store/todoStore";
import { useShoppingStore } from "@/store/shoppingStore";
import { useRecipeStore } from "@/store/recipeStore";
import { useRecipeCategoryStore } from "@/store/recipeCategoryStore";
import { useMealPlanStore } from "@/store/mealPlanStore";

function MainApp() {
  const { activeTab, settingsOpen, householdId, accessToken, user, setActiveTab, memberCount } = useAuthStore();
  const entitled = useSubscriptionStore((s) => s.entitled);
  const source = useSubscriptionStore((s) => s.source);

  // Prefetch slow data sources immediately on app load, before tabs are opened
  useEffect(() => {
    if (householdId) {
      useCalendarStore.getState().load(householdId, accessToken);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ページ全体は動かさず、タブの中身だけをスクロールさせる（globals.css の .app-shell）
  useEffect(() => {
    document.documentElement.classList.add("app-shell");
    return () => document.documentElement.classList.remove("app-shell");
  }, []);

  // 初めて使い始めたとき（入れ直した直後も）に、通知の許可を一度だけ尋ねる。
  // iOS は一度も尋ねていないアプリを「設定 → 通知」に出さないので、ここで聞かないと
  // 利用者が自分で許可する場所が無い。許可されたら「この端末で知らせる」もオンにする。
  // 断られたら iOS はもう聞かせてくれない（状態が prompt に戻らない）ので、二度は出ない。
  // 課金前の画面（LockedScreen）では聞かない。
  const canUseApp = !BILLING_ENABLED || entitled === true;
  useEffect(() => {
    if (!canUseApp || !householdId || !notificationsAvailable()) return;
    let cancelled = false;
    // 起動直後の画面の切り替わりと重ならないよう、少し待ってから
    const timer = setTimeout(async () => {
      if (cancelled || (await notificationPermission()) !== "prompt") return;
      await setChoreNotifyEnabled(true, useTodoStore.getState().routineDefinitions);
    }, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canUseApp, householdId]);

  // user はトークン更新のたびに新しいオブジェクトになるので、id で見張る
  const userId = user?.id;
  useEffect(() => {
    if (userId) useSubscriptionStore.getState().init(userId);
  }, [userId]);

  // ほかのタブの中身を、起動して少したってから裏で読んでおく（タブを開いた瞬間に出るように）。
  // 読んだ内容は端末にも控えるので、次に起動したときも待たずに出る
  useEffect(() => {
    if (!householdId) return;
    const timer = setTimeout(() => {
      useShoppingStore.getState().load(householdId).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [householdId]);
  // 有料のタブ（献立・レシピ）は、使えると分かってから読む
  useEffect(() => {
    if (!householdId || entitled !== true) return;
    const timer = setTimeout(() => {
      if (useRecipeStore.getState().recipes.length === 0) useRecipeStore.getState().load().catch(() => {});
      if (!useRecipeCategoryStore.getState().loaded) useRecipeCategoryStore.getState().load().catch(() => {});
      if (useMealPlanStore.getState().plans.length === 0) useMealPlanStore.getState().load(householdId).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [householdId, entitled]);

  // 紹介の特典（加入から1週間たった分）を付ける。自分が入れた分・紹介した分の両方。
  // 失敗しても何もしない（次に開いたときにまた試す。設定の invite を開いたときも試す）
  useEffect(() => {
    if (userId) useReferralStore.getState().processMine();
  }, [userId]);

  // 有料機能は世帯の全員が権利を持っているときだけ開くので、相手が参加した・
  // 抜けたときは判定し直す（1人で加入していた人が招待すると、相手が加入するまで閉じる）。
  useEffect(() => {
    if (userId && memberCount !== null) useSubscriptionStore.getState().refresh();
  }, [userId, memberCount]);

  // 初回登録で招待コードを入れたが未加入だった人は、加入できた時点でその世帯に参加を申請する
  // （承認されると世帯が移る。ホームの申請の欄が見張っている）
  const [joinError, setJoinError] = useState<string | null>(null);
  useEffect(() => {
    if (!BILLING_ENABLED || source === null) return;
    const code = getPendingJoin();
    if (!code) return;
    clearPendingJoin();
    completePendingJoin(code).then((err) => {
      if (err) {
        setJoinError(err);
        return;
      }
      // ホームに「申請中」を出すために読み込み直す
      reloadAfterMembershipChange();
    });
  }, [source]);

  const premium = entitled === true;
  const solo = memberCount !== null && memberCount <= 1;
  const hiddenTabs = usePrefsStore((s) => s.hiddenTabs);

  // 課金が切れた（解約・支払い失敗）／パートナーが抜けた／設定で非表示にした状態で、消えたタブに
  // 留まったままにしない。タブ自体は BottomTabBar 側で消えているので、ここは表示の後始末。
  useEffect(() => {
    // entitled === null は「判定中」。確定するまで追い出さない。
    const gone =
      (entitled === false && (PREMIUM_TABS as readonly string[]).includes(activeTab)) ||
      (solo && (PAIR_ONLY_TABS as readonly string[]).includes(activeTab)) ||
      (activeTab !== "home" && hiddenTabs.includes(activeTab));
    if (gone) setActiveTab("home");
  }, [entitled, solo, hiddenTabs, activeTab, setActiveTab]);

  // すべての機能が有料。自分が権利を持っていなければ、加入の画面しか出さない。
  // 自分は持っているが相手が切れている場合は、相手が自動で抜けて（subscriptionStore）
  // こちらはソロで使い続けるので、ここでは閉じない。
  if (BILLING_ENABLED && entitled === false && source === null) {
    return <LockedScreen />;
  }

  return (
    <div className="relative flex flex-col h-[100dvh] max-w-xl mx-auto">
      <main
        className="flex-1 overflow-hidden"
        style={{ paddingBottom: "calc(52px + var(--safe-bottom))" }}
      >
        {activeTab === "home" && <HomeTab />}
        {activeTab === "calendar" && <CalendarTab />}
        {activeTab === "cook" && premium && <CookTab />}
        {activeTab === "recipe" && premium && <RecipeTab />}
        {activeTab === "shopping" && <ShoppingTab />}
        {activeTab === "split" && !solo && <SplitTab />}
      </main>

      {joinError && (
        <div className="fixed top-0 inset-x-0 z-50 max-w-xl mx-auto px-5 pt-[calc(var(--safe-top)+12px)]">
          <div className="bg-background border border-border rounded-xl px-4 py-3 flex items-start gap-3 shadow-sm">
            <p className="text-[11px] leading-relaxed flex-1">{joinError}</p>
            <button onClick={() => setJoinError(null)} className="text-[11px] text-muted-foreground underline">
              閉じる
            </button>
          </div>
        </div>
      )}

      <BottomTabBar />
      {settingsOpen && <SettingsPage />}
      {BILLING_ENABLED && <PaywallModal />}
    </div>
  );
}

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-[11px] text-muted-foreground tracking-widest">loading...</p>
    </div>
  );
}

export default function Page() {
  const { user, householdId, loading, displayName, init } = useAuthStore();
  const [welcomeDone, setWelcomeDone] = useState(false);

  // 紹介コードのスライドは、最初の設定の流れの中にいる人にだけ出す（もう使っている人には出さない）。
  // ようこそ・相手・名前のどれかを見せたら「流れの中」の印を立てる。入れられるかは DB に聞く
  // （入れ済み・加入したことがあるなら出さない）
  const referralStatus = useReferralStore((s) => s.status);
  const needsSetup = !!user && (!householdId || displayName === "");
  const [onboardingFlag, setOnboardingFlag] = useState(false);
  useEffect(() => {
    if (!user) return;
    if (needsSetup) setOnboarding(user.id, true);
    setOnboardingFlag(needsSetup || isOnboarding(user.id));
  }, [user, needsSetup]);
  const referralCandidate = !!user && onboardingFlag;
  useEffect(() => {
    if (referralCandidate && householdId) useReferralStore.getState().loadStatus();
  }, [referralCandidate, householdId]);
  // 紹介コードのスライドを済ませたら（ReferralStep が status を「入れられない」にする）印を下ろす
  useEffect(() => {
    if (user && onboardingFlag && householdId && displayName && referralStatus && !referralStatus.eligible) {
      setOnboarding(user.id, false);
      setOnboardingFlag(false);
    }
  }, [user, onboardingFlag, householdId, displayName, referralStatus]);

  useEffect(() => {
    // localStorage は描画後に読む（SSR の出力とズレるため）
    hydratePrefs();
    // iPhone アプリの中では上下の安全領域を二重に取らない（globals.css の .native-app）
    if (isNativeApp()) document.documentElement.classList.add("native-app");
    init();
    // iOS アプリでは、Safari から戻ってきたログインをここで受ける。
    // ブラウザでは何もしない（サーバーの /auth/callback が処理する）。
    initDeepLinkAuth(() => { init(); });
  }, [init]);

  if (loading) return <Loading />;

  if (!user) return <AuthGate />;

  // 最初の設定（スライド）。ようこそ → 相手 → 名前 → 紹介コード → 加入（MainApp の LockedScreen）
  // 名前の null は「まだ読めていない」。"" のときだけ尋ねる。両者を混ぜると、
  // 起動のたびに名前入力が一瞬ちらつく。
  let step: OnboardingStep | null = null;
  if (!householdId) step = welcomeDone ? "household" : "welcome";
  else if (displayName === "") step = "name";
  else if (referralCandidate && referralStatus === null) return <Loading />;
  else if (referralCandidate && referralStatus?.eligible) step = "referral";

  if (step) {
    return (
      <Onboarding
        step={step}
        showReferral={referralCandidate && referralStatus?.eligible !== false}
        onWelcomeDone={() => setWelcomeDone(true)}
      />
    );
  }
  return <MainApp />;
}
