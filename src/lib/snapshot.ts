"use client";

// 前回読み込んだ内容を端末に控えておき、次に開いたときにまず それを出す
// （stale-while-revalidate）。サーバーの最新は裏で読み直して置き換える。
// 起動やタブを開くたびに空の画面や loading... を待たせないため。
//
// 中身は世帯ごと（key に householdId を入れる）。サインアウトで全部消す（clearSnapshots）。
// 読めない・壊れている・入りきらないときは、何もしない（控えが無いのと同じ扱い）。

const PREFIX = "snap:";
const VERSION = 1;

export function readSnapshot<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v: number; data: T };
    return parsed?.v === VERSION ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSnapshot(key: string, data: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ v: VERSION, data }));
  } catch {
    // 容量オーバーなど。控えが無くても動く
  }
}

export function clearSnapshots(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // 消せなくてもサインアウトは止めない
  }
}
