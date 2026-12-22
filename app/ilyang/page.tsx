"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { triggerFileDownload } from "@/lib/excel-utils";
import { HEADERS, parseShipment, shipmentRows, shipmentWorkbook, startsSeller, type Store } from "@/lib/ilyang";
import StoreList from "./StoreList";

type Batch = {
  names: string[];
  stores: (Store & { selected: boolean })[];
  skipped: string[];
  excluded: number;
};

const previewColumns = [0, 1, 4, 5, 7, 9, 10, 12];
const primary = "rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50";

async function readFiles(files: File[]): Promise<Batch> {
  const batch: Batch = { names: [], stores: [], skipped: [], excluded: 0 };
  for (const file of files) {
    if (!/\.xls[xm]?$/i.test(file.name)) throw new Error("엑셀 파일만 선택해 주세요.");
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellHTML: false });
    } catch {
      throw new Error(`${file.name} 파일을 읽지 못했습니다. 암호 또는 파일 손상 여부를 확인해 주세요.`);
    }
    const result = parseShipment(workbook, file.name);
    batch.names.push(file.name);
    batch.stores.push(...result.stores.map(store => ({ ...store, selected: true })));
    batch.skipped.push(...result.skipped);
    batch.excluded += result.excluded;
  }
  return batch;
}

export default function IlyangPage() {
  const input = useRef<HTMLInputElement>(null);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);

  async function open(files: FileList) {
    if (busy || !files.length) return;
    setBusy(true);
    setError("");
    setPage(0);
    try {
      setBatch(await readFiles(Array.from(files)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "파일을 다시 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const selected = batch?.stores.filter(store => store.selected) ?? [];
  const missing = selected.find(store => !store.recipient.trim() || !store.phone.trim() || !store.address.trim());
  const rows = shipmentRows(selected);
  const units = rows.reduce((total, row) => total + Number(row[7]), 0);
  const pageSize = 20;
  const pages = Math.ceil(rows.length / pageSize);

  async function download() {
    if (busy || !batch || !rows.length || missing) return;
    setBusy(true);
    try {
      const bytes = await shipmentWorkbook(rows);
      const name = batch.names.length === 1 ? batch.names[0].replace(/\.xls[xm]?$/i, "") : "일양";
      triggerFileDownload(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${name}_출고통합.xlsx`);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "엑셀 파일을 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex-1 bg-slate-50 px-4 py-8 text-slate-900 sm:py-12">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800">브라우저에서 처리</span>
            파일은 서버로 전송되지 않습니다.
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">일양 출고 통합</h1>
          <p className="text-sm leading-6 text-slate-600 sm:text-base">
            매장별 출고요청서를 품목당 한 행으로 정리해 하나의 엑셀 시트로 만듭니다.
          </p>
        </header>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {!batch ? (
          <>
            <input ref={input} type="file" multiple accept=".xlsx,.xls,.xlsm" hidden
              onChange={e => {
                if (e.target.files) void open(e.target.files);
                e.target.value = "";
              }} />
            <button type="button" disabled={busy} onClick={() => input.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); void open(e.dataTransfer.files); }}
              className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-4 py-14 transition *:pointer-events-none hover:border-emerald-500 ${dragging ? "border-emerald-600 bg-emerald-50" : "border-slate-300 bg-white"}`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mb-4 size-12 rounded-2xl bg-emerald-50 p-2.5 text-emerald-700">
                <path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
              </svg>
              <span className="text-lg font-semibold">{busy ? "출고요청서를 읽고 있습니다…" : "엑셀 파일을 여기에 놓으세요"}</span>
              <span className="mb-5 mt-1 text-sm text-slate-500">GV수입 · DJI 양식 지원 · 여러 파일 동시 선택 가능</span>
              <span className={primary}>파일 선택</span>
            </button>
            <section className="grid gap-4 text-sm leading-6 text-slate-600 sm:grid-cols-3">
              {[
                ["판매처와 배송지", "시트명을 판매처로 사용하고 매니저 또는 점장, 핸드폰번호, 주소를 가져옵니다."],
                ["제품명과 수량", "B열의 품목과 ‘출고수량’ 열을 연결합니다. 합계와 수량이 0이거나 빈 품목은 제외합니다."],
                ["일양 등록 양식", "24개 열을 유지하고 순번은 1부터 매깁니다. 주문번호와 주문인은 비워 둡니다."],
              ].map(([title, detail]) => (
                <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-1 font-bold text-slate-900">{title}</h2>{detail}
                </div>
              ))}
            </section>
          </>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div aria-live="polite">
                  <p className="text-sm text-slate-500">원본 {batch.names.length}개 · 매장 시트 {selected.length}개 선택</p>
                  <h2 className="mt-1 text-xl font-bold">품목 {rows.length.toLocaleString()}행 · 출고 {units.toLocaleString()}개</h2>
                </div>
                <div className="flex gap-2">
                  <button className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold hover:bg-slate-50"
                    onClick={() => { setBatch(null); setError(""); }}>다시 선택</button>
                  <button onClick={download} disabled={busy || !rows.length || !!missing} className={primary}>{busy ? "저장 중…" : "엑셀 다운로드"}</button>
                </div>
              </div>
              {!!(batch.skipped.length || batch.excluded) && (
                <details className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">
                  <summary className="cursor-pointer">제외 내역 · 시트 {batch.skipped.length}개 · 수량이 0이거나 빈 품목 {batch.excluded}행</summary>
                  {batch.skipped.map((reason, i) => <p key={i} className="mt-1 break-all text-xs">{reason}</p>)}
                </details>
              )}
              {!batch.stores.length && <p role="alert" className="mt-3 text-sm text-red-700">출고할 품목이 없습니다. B열의 ‘품목’과 ‘출고수량’ 제목을 확인해 주세요.</p>}
              {missing && <p role="alert" className="mt-3 text-sm text-red-700">{missing.sheet} 시트의 누락된 배송 정보를 입력하거나 선택을 해제해 주세요.</p>}
            </section>

            {!!batch.stores.length && <StoreList stores={batch.stores} onChange={stores => {
              setBatch({ ...batch, stores });
              setPage(0);
            }} />}

            {!!rows.length && (
              <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <h2 className="font-bold">결과 미리보기</h2>
                  <div className="flex items-center gap-3 text-sm">
                    <button disabled={!page} onClick={() => setPage(page - 1)} className="disabled:text-slate-400">이전</button>
                    {page + 1} / {pages}
                    <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="disabled:text-slate-400">다음</button>
                  </div>
                </div>
                <div className="overflow-auto">
                  <table className="w-full whitespace-nowrap text-left text-sm">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>{previewColumns.map(i => <th className="px-4 py-3" key={i}>{HEADERS[i]}</th>)}</tr>
                    </thead>
                    <tbody>
                      {rows.slice(page * pageSize, (page + 1) * pageSize).map((row, i) => (
                        <tr key={row[0]} className={startsSeller(rows, page * pageSize + i) ? "bg-[#ffff00] font-bold" : "border-t border-slate-100 hover:bg-slate-50"}>
                          {previewColumns.map(i => <td key={i} className="px-4 py-3">{row[i]}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="p-4 text-xs text-slate-500">값이 있는 8개 열만 표시합니다. 다운로드 파일에는 주문번호와 주문인을 포함한 24개 열이 모두 들어갑니다.</p>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
