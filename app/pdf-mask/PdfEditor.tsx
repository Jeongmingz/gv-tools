import { useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { exportMaskedPdf, type Mask, type Masks } from "@/lib/pdf-mask";
import MaskPage from "./MaskPage";

const button =
  "cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const active =
  "rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-300";

type Props = {
  pdf: PDFDocumentProxy;
  filename: string;
  signal: AbortSignal;
  onClose: () => void;
};

export default function PdfEditor({ pdf, filename, signal, onClose }: Props) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState(false);
  const [masks, setMasks] = useState<Masks>({});
  const [undone, setUndone] = useState<Masks>({});
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(false);
  const current = masks[page] ?? [];
  const redo = undone[page] ?? [];
  const marked = Object.entries(masks).filter(([, areas]) => areas.length);
  const count = marked.reduce((sum, [, areas]) => sum + areas.length, 0);
  const busy = progress > 0;

  function edit(areas: Mask[], removed: Mask[]) {
    setMasks({ ...masks, [page]: areas });
    setUndone({ ...undone, [page]: removed });
  }

  async function download() {
    setProgress(1);
    setError(false);
    try {
      const bytes = await exportMaskedPdf(pdf, masks, signal, setProgress);
      if (signal.aborted) return;
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename.replace(/\.pdf$/i, "") + "_마스킹.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setProgress(0);
    }
  }

  return (
    <section className="mt-3 grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:mt-5 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0 px-4 py-3 sm:p-5">
        <div className="flex items-center gap-2">
          <h2 className="truncate font-semibold" title={filename}>
            {filename}
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!count || window.confirm("현재 작업을 닫으면 마스킹 영역이 모두 사라집니다. 닫을까요?"))
                onClose();
            }}
            className="shrink-0 cursor-pointer text-xs text-slate-500 underline underline-offset-4"
          >
            파일 닫기
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600" aria-live="polite">
          총 {pdf.numPages}페이지 · 마스킹 {count}개
        </p>
      </div>
      <button
        type="button"
        disabled={busy || !count}
        onClick={download}
        className="order-4 mx-4 mb-4 cursor-pointer self-center rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 sm:order-none sm:m-5"
      >
        {busy ? `저장 중 ${progress} / ${pdf.numPages}` : "마스킹 PDF 다운로드"}
      </button>
      <p className="col-span-full order-2 px-4 pb-4 text-sm leading-relaxed break-keep text-slate-600 sm:order-none sm:px-5">
        저장 전에 모든 페이지를 확인하세요. 저장본은 전체 페이지가 이미지로 변환되어 텍스트 검색·복사, 양식
        편집, 전자서명 검증이 불가능합니다.
      </p>
      {error && (
        <p className="col-span-full order-3 px-5 pb-4 text-sm text-red-700 sm:order-none" role="alert">
          PDF를 저장하지 못했습니다. 원본 파일과 브라우저의 여유 메모리를 확인해 주세요.
        </p>
      )}
      <fieldset disabled={busy} className="col-span-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 p-3 sm:px-5">
          <div className="flex items-center gap-2">
            <button
              className={button}
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              aria-label="이전 페이지"
            >
              ←
            </button>
            <input
              key={page}
              aria-label="페이지 번호"
              inputMode="numeric"
              defaultValue={page}
              className="w-12 rounded-lg border border-slate-200 py-2 text-center text-sm tabular-nums"
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              onBlur={({ currentTarget }) => {
                const requested = Number(currentTarget.value);
                if (Number.isInteger(requested) && requested >= 1 && requested <= pdf.numPages)
                  setPage(requested);
                else currentTarget.value = String(page);
              }}
            />
            <span className="text-sm text-slate-500">/ {pdf.numPages}</span>
            <button
              className={button}
              disabled={page === pdf.numPages}
              onClick={() => setPage(page + 1)}
              aria-label="다음 페이지"
            >
              →
            </button>
          </div>
          <select
            aria-label="확대 비율"
            className={button}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          >
            {[50, 75, 100, 125, 150, 200, 300].map((value) => (
              <option key={value} value={value}>
                {value}%
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5">
            <button aria-pressed={!pan} className={pan ? button : active} onClick={() => setPan(false)}>
              마스킹
            </button>
            <button aria-pressed={pan} className={pan ? active : button} onClick={() => setPan(true)}>
              이동
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              className={button}
              disabled={!current.length}
              onClick={() => edit(current.slice(0, -1), [...redo, current[current.length - 1]])}
            >
              실행 취소
            </button>
            <button
              className={button}
              disabled={!redo.length}
              onClick={() => edit([...current, redo[redo.length - 1]], redo.slice(0, -1))}
            >
              다시 실행
            </button>
          </div>
        </div>
        <MaskPage
          key={page}
          pdf={pdf}
          number={page}
          masks={current}
          zoom={zoom}
          pan={pan}
          disabled={busy}
          onAdd={(mask) => edit([...current, mask], [])}
        />
        <div className="flex flex-wrap items-center gap-2 p-4 text-sm text-slate-600">
          <span>{marked.length ? "마스킹한 페이지" : "가릴 영역을 드래그하면 다운로드할 수 있습니다."}</span>
          {marked.map(([number, areas]) => (
            <button
              key={number}
              onClick={() => setPage(Number(number))}
              className={Number(number) === page ? active : button}
            >
              {number}쪽 · {areas.length}개
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
