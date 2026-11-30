import type { SupabaseClient } from "@supabase/supabase-js";

// 世帯をまたいでデータを移すときの共通処理。
// 解散（/api/household/dissolve）と参加（/api/household/join）の両方が使う。
//
// 移動: 本人にしか見えない買い物アイテム。置いていくと本人からも見えなくなるので、
//       どちらの場合も行ごと持っていく。
//
// 複製: 家事ルーティン・家事のセット・やること・献立。2026-12-01 から、複製するのは
//       「1人で使っていた人が、相手の世帯に移るとき」だけ（copyOwnSetup = true）。
//       しかも、前の相手と2人でいた期間（household_hidden_periods）に作られたものは除く。
//       1人で用意したものは引き継ぐが、前の相手と決めたものは次の相手に見せない、という
//       部屋の決まりに合わせている。
//       解散（2人のうち1人が抜ける）では複製しない。2人で決めたものなので、抜ける人は持っていかない。
//
// レシピは動かさない。持ち主が人なので、世帯を移っても自動でついてくる。
// 割り勘と共有の買い物リストも動かさない（相手との記録。抜けた時点で見えなくなる）。

type Row = Record<string, unknown>;

/**
 * 行を複製する。id は呼び出し側で振り直す。
 * DB 任せにすると元の行と新しい行の対応が取れず、
 * 献立からレシピへの参照を張り替えられない（複数行 insert の戻り順は保証がない）。
 */
function copyRows(rows: Row[], householdId: string): Row[] {
  return rows.map((r) => ({ ...r, id: crypto.randomUUID(), household_id: householdId }));
}

/** 前の相手と2人でいた期間に作られた行を除く */
function outsidePeriods(rows: Row[], periods: { started_at: string; ended_at: string }[]): Row[] {
  return rows.filter((r) => {
    const at = r.created_at ? new Date(r.created_at as string).getTime() : null;
    if (at === null) return true;
    return !periods.some((p) => at >= new Date(p.started_at).getTime() && at < new Date(p.ended_at).getTime());
  });
}

/**
 * from の世帯から to の世帯へ、userId の人が持っていくものを移す。
 * copyOwnSetup が true のとき（1人で使っていた人が移るとき）だけ、1人で用意した
 * 家事・やること・献立を複製する。
 * 失敗したらエラーメッセージを返す。成功なら null。
 */
export async function transferHouseholdData(
  admin: SupabaseClient,
  fromHouseholdId: string,
  toHouseholdId: string,
  userId: string,
  { copyOwnSetup }: { copyOwnSetup: boolean }
): Promise<string | null> {
  // 自分にしか見えない買い物アイテムは移動（複製ではない）
  const { error: moveError } = await admin
    .from("shopping_items")
    .update({ household_id: toHouseholdId })
    .eq("household_id", fromHouseholdId)
    .eq("user_id", userId);
  if (moveError) return moveError.message;

  if (!copyOwnSetup) return null;

  const { data: periodRows } = await admin
    .from("household_hidden_periods")
    .select("started_at, ended_at")
    .eq("household_id", fromHouseholdId);
  const periods = (periodRows ?? []) as { started_at: string; ended_at: string }[];

  const { data: routines } = await admin
    .from("routine_definitions").select("*").eq("household_id", fromHouseholdId);
  // 前の相手の担当の家事は持っていかない。自分の担当は自分のまま
  const myRoutines = outsidePeriods((routines ?? []) as Row[], periods)
    .filter((r) => r.user_id === null || r.user_id === userId);
  const routineRows = copyRows(myRoutines, toHouseholdId);
  if (routineRows.length > 0) {
    const { error } = await admin.from("routine_definitions").insert(routineRows);
    if (error) return error.message;
  }

  // 家事のセット（表がまだ無い＝SQL 未実行なら data が空で何もしない）
  const { data: choreSets } = await admin
    .from("chore_sets").select("*").eq("household_id", fromHouseholdId);
  const setRows = copyRows(outsidePeriods((choreSets ?? []) as Row[], periods), toHouseholdId);
  if (setRows.length > 0) {
    const { error } = await admin.from("chore_sets").insert(setRows);
    if (error) return error.message;
  }

  const { data: todos } = await admin
    .from("shared_todos").select("*").eq("household_id", fromHouseholdId);
  const todoRows = copyRows(outsidePeriods((todos ?? []) as Row[], periods), toHouseholdId)
    .map((r) => ({ ...r, created_by: r.created_by === userId ? userId : null }));
  if (todoRows.length > 0) {
    const { error } = await admin.from("shared_todos").insert(todoRows);
    if (error) return error.message;
  }

  const { data: plans } = await admin
    .from("meal_plans").select("*").eq("household_id", fromHouseholdId);
  const planRows = copyRows(outsidePeriods((plans ?? []) as Row[], periods), toHouseholdId);
  if (planRows.length > 0) {
    // 自分のレシピを指した献立だけ参照を残す。相手のレシピを指したものは
    // 移った先で見えないので外す。料理名は label に入っているので表示は崩れない。
    const { data: mine } = await admin.from("recipes").select("id").eq("owner_id", userId);
    const myRecipeIds = new Set((mine ?? []).map((r) => r.id as string));
    const rows = planRows.map((r) => ({
      ...r,
      recipe_id: r.recipe_id && myRecipeIds.has(r.recipe_id as string) ? r.recipe_id : null,
    }));
    const { error } = await admin.from("meal_plans").insert(rows);
    if (error) return error.message;
  }

  return null;
}
