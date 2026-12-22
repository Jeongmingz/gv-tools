import type { Store } from "@/lib/ilyang";

type Selection = Store & { selected: boolean };

type Props = {
  stores: Selection[];
  onChange: (stores: Selection[]) => void;
};

const fields = [
  ["recipient", "수령인"],
  ["phone", "전화번호"],
  ["address", "주소"],
] as const;

export default function StoreList({ stores, onChange }: Props) {
  function update(index: number, patch: Partial<Selection>) {
    onChange(stores.map((store, i) => i === index ? { ...store, ...patch } : store));
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5">
        <h2 className="font-bold">매장 선택 및 배송 정보</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-emerald-700"
            checked={stores.every(store => store.selected)}
            onChange={e => onChange(stores.map(store => ({ ...store, selected: e.target.checked })))} />
          전체 선택
        </label>
      </div>
      <div className="max-h-96 overflow-y-auto border-t border-slate-100">
        {stores.map((store, index) => (
          <div key={index} className="grid gap-3 border-b border-slate-100 p-4 last:border-0 sm:grid-cols-2 lg:grid-cols-[1.6fr_0.8fr_1fr_2fr]">
            <label className="flex min-w-0 items-center gap-3 sm:col-span-2 lg:col-span-1">
              <input type="checkbox" className="size-4 shrink-0 accent-emerald-700" checked={store.selected}
                onChange={e => update(index, { selected: e.target.checked })} />
              <span className="min-w-0">
                <span title={store.source} className="block truncate text-xs text-slate-500">{store.source}</span>
                <span className="block break-keep text-sm font-semibold">{store.sheet}</span>
                <span className="text-xs text-slate-500">{store.items.length}행 · {store.quantityColumn}열 출고수량</span>
              </span>
            </label>
            {fields.map(([key, title]) => (
              <label key={key} className={key === "address" ? "sm:col-span-2 lg:col-span-1" : ""}>
                <span className="text-xs text-slate-500">{title}</span>
                <input value={store[key]} disabled={!store.selected} aria-label={`${store.sheet} ${title}`}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-2 py-2 text-sm outline-emerald-700 disabled:bg-slate-50 disabled:text-slate-400 aria-invalid:border-red-500"
                  aria-invalid={store.selected && !store[key].trim()}
                  onChange={e => update(index, { [key]: e.target.value })} />
              </label>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
