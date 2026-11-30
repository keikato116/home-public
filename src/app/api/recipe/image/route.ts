import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/entitlement";
import { fetchPublicImage } from "@/lib/server/safeFetch";

// 外部サイトのレシピ画像（URL から取り込んだときの og:image）を、このサーバー経由で返す。
//
// 画面の CSP（next.config.mjs）は画像の読み込み先を自分と Supabase に絞っているので、
// 外部の画像をそのまま <img> に入れると止められる。読み込み先を広げる（https: を全部許す）と、
// 画面に差し込まれたスクリプトが画像の URL に情報を乗せて外へ送れてしまうので、こちらで中継する。
//
// 守り:
//   - ログイン必須（だれでも使える中継にしない）
//   - 内部のアドレスには行かせない、大きさと時間の上限（safeFetch）
//   - 返すのは JPEG・PNG・WebP・GIF・AVIF だけ。SVG は返さない（スクリプトを持てる）
//   - 返す画像はこの URL を直接開いても何も動かないようにする（CSP sandbox・nosniff）
export async function GET(request: Request) {
  const denied = await requireUser();
  if (denied) return denied;

  const url = new URL(request.url).searchParams.get("url");
  if (!url || !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: "url required" }, { status: 400 });
  }

  try {
    const { bytes, contentType } = await fetchPublicImage(url, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
    });
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": contentType,
        // 同じ画像は端末で1日使い回す（ログインした人だけの中継なので private）
        "Cache-Control": "private, max-age=86400",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
