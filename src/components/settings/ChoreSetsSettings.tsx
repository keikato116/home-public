"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import {
  useChoreSetStore, PRESET_CHORE_SETS, type ChoreSet, type ChoreSetItem,
} from "@/store/choreSetStore";
import { WeightChip, WEIGHT_LABEL } from "./WeightChip";

// 家事のセット。ホームの CHORES の「+ add」で押すと、中の家事がその日の一度きりの家事としてまとめて入る。
// 例: 自炊 = 買い出し・調理・片付け（食洗機）

const blankItem = (): ChoreSetItem => ({ label: "", weight: 2 });

function SetEditor({
  initial, onSave, onCancel, onDelete,
}: {
  initial: { name: string; items: ChoreSetItem[] };
  onSave: (name: string, items: ChoreSetItem[]) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [name, setName] = useState(initial.name);
  const [items, setItems] = useState<ChoreSetItem[]>(initial.items.length ? initial.items : [blankItem()]);

  const patch = (i: number, p: Partial<ChoreSetItem>) =>
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <div className="py-2.5 border-b border-border/40 space-y-1.5">
      <input
        autoFocus
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
        placeholder="set name（例: 自炊）"
        className="w-full bg-transparent text-[12px] outline-none placeholder:text-muted-foreground border-b border-border pb-0.5"
      />
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-2 pl-3">
          <input
            value={it.label}
            maxLength={40}
            onChange={(e) => patch(i, { label: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && it.label.trim() && i === items.length - 1 && items.length < 20) {
                setItems((xs) => [...xs, blankItem()]);
              }
            }}
            placeholder="chore"
            className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground border-b border-border/60 pb-0.5"
          />
          <WeightChip weight={it.weight} onChange={(w) => patch(i, { weight: w })} label={it.label || "家事"} />
          <button
            type="button"
            onClick={() => setItems((xs) => (xs.length === 1 ? [blankItem()] : xs.filter((_, j) => j !== i)))}
            className="text-muted-foreground/40 hover:text-muted-foreground text-[14px] leading-none w-4"
            aria-label="この家事を外す"
          >
            ×
          </button>
        </div>
      ))}
      <div className="flex items-center gap-3 pl-3 pt-0.5">
        {items.length < 20 && (
          <button
            type="button"
            onClick={() => setItems((xs) => [...xs, blankItem()])}
            className="text-[10px] text-muted-foreground/60 hover:text-muted-foreground"
          >
            + chore
          </button>
        )}
        <span className="flex-1" />
        {onDelete && (
          <button type="button" onClick={onDelete} className="text-[10px] text-red-500/70">
            delete
          </button>
        )}
        <button type="button" onClick={onCancel} className="text-[10px] text-muted-foreground/60">
          cancel
        </button>
        <button type="button" onClick={() => onSave(name, items)} className="text-[10px] text-foreground">
          save
        </button>
      </div>
    </div>
  );
}

export function ChoreSetsSettings() {
  const { householdId } = useAuthStore();
  const { sets, loaded, error: loadError, load, save, remove } = useChoreSetStore();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (householdId) load(householdId);
  }, [householdId, load]);

  const handleSave = async (name: string, items: ChoreSetItem[], id?: string) => {
    if (!householdId) return;
    setError(null);
    const err = await save(householdId, name, items, id);
    if (err) setError(err);
    else setEditing(null);
  };

  const handleDelete = async (s: ChoreSet) => {
    setError(null);
    const err = await remove(s.id);
    if (err) setError(err);
    else setEditing(null);
  };

  const addPreset = async (p: (typeof PRESET_CHORE_SETS)[number]) => {
    await handleSave(p.name, p.items);
  };

  const missingPresets = PRESET_CHORE_SETS.filter((p) => !sets.some((s) => s.name === p.name));

  return (
    <div>
      <p className="text-[10px] tracking-widest text-muted-foreground uppercase mb-3">chore sets</p>
      <p className="text-[10px] text-muted-foreground/70 leading-relaxed mb-1">
        ホームの CHORES の「+ add」から、まとめて入れられる家事の組み合わせです（その日だけの家事として入ります）。
      </p>
      {(error || (loaded && loadError)) && (
        <p className="text-[11px] text-red-500 mb-1">{error ?? loadError}</p>
      )}

      <div className="space-y-0">
        {sets.map((s) =>
          editing === s.id ? (
            <SetEditor
              key={s.id}
              initial={{ name: s.name, items: s.items }}
              onSave={(name, items) => handleSave(name, items, s.id)}
              onCancel={() => setEditing(null)}
              onDelete={() => handleDelete(s)}
            />
          ) : (
            <button
              key={s.id}
              type="button"
              onClick={() => { setError(null); setEditing(s.id); }}
              className="w-full text-left py-2.5 border-b border-border/40"
            >
              <span className="text-[12px]">{s.name}</span>
              <span className="block text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                {s.items
                  .map((i) => (i.weight === 2 ? i.label : `${i.label}（${WEIGHT_LABEL[i.weight] ?? "普"}）`))
                  .join("・")}
              </span>
            </button>
          ),
        )}

        {editing === "new" ? (
          <SetEditor
            initial={{ name: "", items: [] }}
            onSave={(name, items) => handleSave(name, items)}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
            <button
              onClick={() => { setError(null); setEditing("new"); }}
              className="text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              + add
            </button>
            {loaded && !loadError && missingPresets.map((p) => (
              <button
                key={p.name}
                onClick={() => addPreset(p)}
                className="text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
              >
                + {p.name}（{p.items.map((i) => i.label).join("・")}）
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
