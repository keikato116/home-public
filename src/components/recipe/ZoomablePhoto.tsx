"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { RecipePhoto } from "./RecipePhoto";

// レシピ写真の拡大表示。2本指で広げる・縮める、拡大中は1本指で動かせる、ダブルタップで拡大と元に戻すを切り替え。
// 画面全体（viewport）は拡大できない設定なので、写真だけをここで拡大する。
// 等倍のときに1回タップするか、右上の × で閉じる。

const MIN = 1;
const MAX = 5;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;
const TAP_SLOP = 8;

type Pt = { x: number; y: number };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 拡大した写真が画面の外へ行きすぎないように、動かせる量を抑える */
function clampOffset(t: Pt, scale: number, box: DOMRect | undefined): Pt {
  if (!box || scale <= 1) return { x: 0, y: 0 };
  const mx = ((scale - 1) * box.width) / 2;
  const my = ((scale - 1) * box.height) / 2;
  return { x: clamp(t.x, -mx, mx), y: clamp(t.y, -my, my) };
}

export function ZoomablePhoto({ src, onClose }: { src: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ scale: 1, t: { x: 0, y: 0 } });
  const [animate, setAnimate] = useState(false);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<{ scale: number; t: Pt; dist: number; mid: Pt } | null>(null);
  const pan = useRef<{ start: Pt; t: Pt } | null>(null);
  const down = useRef<{ at: Pt; moved: boolean } | null>(null);
  const lastTap = useRef<{ time: number; at: Pt } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 画面上の点を、写真の枠の中心からの位置に直す */
  const local = (p: Pt): Pt => {
    const r = box.current?.getBoundingClientRect();
    return r ? { x: p.x - (r.left + r.width / 2), y: p.y - (r.top + r.height / 2) } : p;
  };
  const rect = () => box.current?.getBoundingClientRect();

  const startPinch = () => {
    const [a, b] = Array.from(pointers.current.values());
    gesture.current = {
      scale: view.scale,
      t: view.t,
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
    };
    pan.current = null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimate(false);
    if (pointers.current.size === 2) {
      startPinch();
      down.current = null;
    } else if (pointers.current.size === 1) {
      down.current = { at: { x: e.clientX, y: e.clientY }, moved: false };
      pan.current = { start: { x: e.clientX, y: e.clientY }, t: view.t };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.current && Math.hypot(e.clientX - down.current.at.x, e.clientY - down.current.at.y) > TAP_SLOP) {
      down.current.moved = true;
    }
    const g = gesture.current;
    if (pointers.current.size >= 2 && g) {
      const [a, b] = Array.from(pointers.current.values());
      const scale = clamp((g.scale * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist, MIN, MAX);
      const mid = local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      // 指の間の点が、写真の同じ場所の上に居続けるように動かす
      const k = scale / g.scale;
      const t = { x: mid.x - (g.mid.x - g.t.x) * k, y: mid.y - (g.mid.y - g.t.y) * k };
      setView({ scale, t: clampOffset(t, scale, rect()) });
    } else if (pan.current && view.scale > 1) {
      const p = pan.current;
      const t = { x: p.t.x + e.clientX - p.start.x, y: p.t.y + e.clientY - p.start.y };
      setView((v) => ({ scale: v.scale, t: clampOffset(t, v.scale, rect()) }));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 1) {
      // 2本指から1本に減ったら、残った指で動かすのを続ける
      gesture.current = null;
      const [p] = Array.from(pointers.current.values());
      pan.current = { start: p, t: view.t };
      return;
    }
    if (pointers.current.size > 0) return;
    gesture.current = null;
    pan.current = null;

    if (view.scale < 1.05) setView({ scale: 1, t: { x: 0, y: 0 } });

    const tap = down.current;
    down.current = null;
    if (!tap || tap.moved) return;

    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.time < DOUBLE_TAP_MS && Math.hypot(prev.at.x - tap.at.x, prev.at.y - tap.at.y) < 30) {
      // ダブルタップ: 拡大中なら元に戻す。等倍ならタップした所を中心に拡大
      lastTap.current = null;
      if (closeTimer.current) clearTimeout(closeTimer.current);
      setAnimate(true);
      if (view.scale > 1) {
        setView({ scale: 1, t: { x: 0, y: 0 } });
      } else {
        const p = local(tap.at);
        const t = { x: -p.x * (DOUBLE_TAP_SCALE - 1), y: -p.y * (DOUBLE_TAP_SCALE - 1) };
        setView({ scale: DOUBLE_TAP_SCALE, t: clampOffset(t, DOUBLE_TAP_SCALE, rect()) });
      }
      return;
    }
    lastTap.current = { time: now, at: tap.at };
    // 等倍のときの1回タップで閉じる（ダブルタップの1回目と区別するため少し待つ）
    if (view.scale <= 1) {
      closeTimer.current = setTimeout(() => {
        if (lastTap.current?.time === now) onClose();
      }, DOUBLE_TAP_MS);
    }
  };

  // 詳細の画面の中に置くと、その枠を基準に位置がずれるので body の直下に出す
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 bg-black z-[60]" data-zoomable-photo>
      <div
        ref={box}
        className="absolute inset-0 flex items-center justify-center overflow-hidden select-none"
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          // will-change を付けると拡大した写真がぼやけたままになる（等倍の絵を引き伸ばすため）
          data-zoom-layer
          className="w-full h-full flex items-center justify-center"
          style={{
            transform: `translate(${view.t.x}px, ${view.t.y}px) scale(${view.scale})`,
            transition: animate ? "transform 200ms ease-out" : undefined,
          }}
        >
          <RecipePhoto src={src} alt="" className="max-w-full max-h-full object-contain pointer-events-none" />
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="閉じる"
        className="absolute right-4 w-9 h-9 flex items-center justify-center rounded-full bg-black/50 text-white"
        style={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      >
        <X size={18} />
      </button>
    </div>,
    document.body,
  );
}
