import { useEffect, useReducer, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Hand,
  Minus,
  PanelLeft,
  Plus,
  Redo2,
  Scan,
  SquareDashed,
  Undo2,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { exportMaskedPdf } from "@/lib/pdf-mask";
import { editorReducer, initialEditor, type Zoom } from "@/lib/pdf-editor";
import MaskPage from "./MaskPage";
import Pages from "./Pages";

const button =
  "inline-flex h-9 min-w-8 sm:min-w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1.5 sm:px-2 text-sm font-medium text-slate-700 transition enabled:hover:bg-slate-100 aria-pressed:bg-emerald-100 aria-pressed:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-emerald-600 [&_svg]:size-[18px]";
const divider = "mx-1 hidden h-5 w-px bg-slate-200 md:block";
const levels = [10, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 400, 500];

type Props = {
  pdf: PDFDocumentProxy;
  filename: string;
  signal: AbortSignal;
  onClose: () => void;
};

export default function PdfEditor({ pdf, filename, signal, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ page, masks, past, future }, dispatch] = useReducer(editorReducer, initialEditor);
  const [zoom, setZoom] = useState<Zoom>("page");
  const [percent, setPercent] = useState(100);
  const [pan, setPan] = useState(false);
  const [space, setSpace] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(false);
  const count = past.length;
  const busy = progress > 0;
  const moving = pan || space;
  const smaller = levels.findLast((value) => value < percent - 0.01);
  const bigger = levels.find((value) => value > percent + 0.01);

  function navigate(number: number) {
    if (Number.isInteger(number) && number >= 1 && number <= pdf.numPages) {
      dispatch({ type: "navigate", page: number });
    }
  }

  useEffect(() => {
    const editor = dialog.current!;
    editor.showModal();
    editor.querySelector<HTMLElement>('[role="region"]')?.focus({ preventScroll: true });
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const media = window.matchMedia("(min-width: 768px)");
    const onResize = () => setPagesOpen(media.matches);
    media.addEventListener("change", onResize);
    return () => {
      media.removeEventListener("change", onResize);
      document.body.style.overflow = previous;
      editor.close();
    };
  }, []);

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (busy || event.defaultPrevented || event.isComposing || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.matches("input, textarea") || target.isContentEditable))
        return;
      if (event.ctrlKey || event.metaKey) {
        if (event.code !== "KeyZ" && event.code !== "KeyY") return;
        event.preventDefault();
        dispatch({ type: event.code === "KeyY" || event.shiftKey ? "redo" : "undo" });
        return;
      }
      if (target instanceof HTMLSelectElement) return;
      if (event.code === "Space") {
        if (target instanceof HTMLButtonElement && target.matches(":focus-visible")) return;
        event.preventDefault();
        setSpace(true);
      } else if (["ArrowRight", "PageDown", "ArrowLeft", "PageUp"].includes(event.code)) {
        event.preventDefault();
        const next = event.code === "ArrowRight" || event.code === "PageDown";
        dispatch({ type: "navigate", page: Math.min(pdf.numPages, Math.max(1, page + (next ? 1 : -1))) });
      }
    }
    function release() {
      setSpace(false);
    }
    function up(event: KeyboardEvent) {
      if (event.code === "Space") release();
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [busy, page, pdf.numPages]);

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
    <dialog
      ref={dialog}
      aria-label="PDF 마스킹"
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-white text-slate-900 open:flex open:flex-col"
      onCancel={(event) => {
        event.preventDefault();
        if (!window.matchMedia("(min-width: 768px)").matches) setPagesOpen(false);
      }}
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-2 py-2 sm:gap-3 sm:px-5 sm:py-3">
        <button
          className={button}
          disabled={busy}
          aria-label="파일 닫기"
          title="파일 닫기"
          onClick={() => {
            if (!count || window.confirm("파일을 닫으면 마스킹 작업이 사라집니다. 닫을까요?")) onClose();
          }}
        >
          <ArrowLeft />
        </button>
        <div className="hidden items-center gap-2 border-r border-slate-200 pr-4 md:flex">
          <span className="rounded-lg bg-emerald-700 p-1.5 text-white">
            <Scan size={19} />
          </span>
          <h1 className="whitespace-nowrap font-semibold tracking-tight">PDF 마스킹</h1>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold" title={filename}>
            {filename}
          </h2>
          <p className="text-xs text-slate-500" aria-live="polite">
            총 {pdf.numPages}페이지 · 마스킹 {count}개
          </p>
        </div>
        <button
          type="button"
          disabled={busy || !count}
          onClick={download}
          aria-label="마스킹 PDF 다운로드"
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 sm:px-5"
        >
          <Download size={17} />
          {busy ? (
            `저장 중 ${progress} / ${pdf.numPages}`
          ) : (
            <span>
              <span className="hidden sm:inline">마스킹 PDF </span>다운로드
            </span>
          )}
        </button>
      </header>
      <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="grid shrink-0 grid-cols-[auto_1fr] items-center gap-y-1 border-b border-slate-200 px-2 py-1.5 md:grid-cols-[1fr_auto_1fr] md:px-4 md:py-2">
          <div className="col-span-full flex items-center justify-between md:col-span-1 md:justify-start">
            <div className="flex items-center gap-0.5">
              <button
                className={button}
                aria-label="페이지 목록"
                title="페이지 목록"
                aria-pressed={pagesOpen}
                onClick={() => setPagesOpen(!pagesOpen)}
              >
                <PanelLeft />
              </button>
              <span className={divider} />
              <button className={button} aria-pressed={!moving} onClick={() => setPan(false)}>
                <SquareDashed />
                마스킹
              </button>
              <button
                className={button}
                aria-pressed={moving}
                title="이동 (스페이스바를 누른 채 드래그)"
                onClick={() => setPan(true)}
              >
                <Hand />
                이동
              </button>
              <span className={divider} />
            </div>
            <div className="flex items-center">
              <button
                className={button}
                aria-label="실행 취소"
                title="실행 취소 (Ctrl / ⌘ + Z)"
                disabled={!count}
                onClick={() => dispatch({ type: "undo" })}
              >
                <Undo2 />
              </button>
              <button
                className={button}
                aria-label="다시 실행"
                title="다시 실행 (Ctrl / ⌘ + Shift + Z)"
                disabled={!future.length}
                onClick={() => dispatch({ type: "redo" })}
              >
                <Redo2 />
              </button>
            </div>
          </div>
          <div className="flex items-center md:col-start-2 md:row-start-1">
            <button
              className={button}
              disabled={page === 1}
              onClick={() => navigate(page - 1)}
              aria-label="이전 페이지"
              title="이전 페이지 (←)"
            >
              <ChevronLeft />
            </button>
            <input
              key={page}
              aria-label="페이지 번호"
              inputMode="numeric"
              defaultValue={page}
              className="h-8 w-10 rounded-md border border-slate-300 bg-white text-center text-sm tabular-nums focus:outline-emerald-600"
              onFocus={(event) => event.currentTarget.select()}
              onKeyDown={(event) => {
                if (event.key === "Escape") event.currentTarget.value = String(page);
                if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
              }}
              onBlur={({ currentTarget }) => {
                const number = Number(currentTarget.value);
                currentTarget.value = String(page);
                navigate(number);
              }}
            />
            <span className="ml-1.5 whitespace-nowrap text-sm tabular-nums text-slate-500">
              / {pdf.numPages}
            </span>
            <button
              className={button}
              disabled={page === pdf.numPages}
              onClick={() => navigate(page + 1)}
              aria-label="다음 페이지"
              title="다음 페이지 (→)"
            >
              <ChevronRight />
            </button>
          </div>
          <div className="flex items-center justify-self-end md:col-start-3 md:row-start-1">
            <button
              className={button}
              aria-label="축소"
              title="축소"
              disabled={!smaller}
              onClick={() => smaller && setZoom(smaller)}
            >
              <Minus />
            </button>
            <select
              aria-label="확대 비율"
              className="h-9 w-[93px] cursor-pointer rounded-lg border border-slate-200 bg-white px-1 text-center text-xs font-medium text-slate-800 sm:w-32 sm:text-sm"
              value={zoom}
              onChange={(event) => {
                const value = event.target.value;
                setZoom(value === "page" || value === "width" ? value : Number(value));
                event.target.blur();
              }}
            >
              <option value="page">페이지 맞춤</option>
              <option value="width">너비 맞춤</option>
              {levels.map((value) => (
                <option key={value} value={value}>
                  {value}%
                </option>
              ))}
            </select>
            <button
              className={button}
              aria-label="확대"
              title="확대"
              disabled={!bigger}
              onClick={() => bigger && setZoom(bigger)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1">
          {pagesOpen && (
            <>
              <button
                aria-label="목록 닫기"
                className="absolute inset-0 z-10 bg-slate-900/25 md:hidden"
                onClick={() => setPagesOpen(false)}
              />
              <div className="absolute inset-y-0 left-0 z-10 flex md:static">
                <Pages
                  pdf={pdf}
                  page={page}
                  masks={masks}
                  navigate={(value) => {
                    navigate(value);
                    if (!window.matchMedia("(min-width: 768px)").matches) setPagesOpen(false);
                  }}
                />
              </div>
            </>
          )}
          <MaskPage
            pdf={pdf}
            number={page}
            masks={masks[page] ?? []}
            zoom={zoom}
            pan={moving}
            disabled={busy}
            onPercent={setPercent}
            onAdd={(mask) => dispatch({ type: "add", mask })}
          />
        </div>
      </fieldset>
      {error && (
        <p className="bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          PDF를 저장하지 못했습니다. 원본 파일과 브라우저의 여유 메모리를 확인해 주세요.
        </p>
      )}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-200 px-3 py-2 text-xs text-slate-600 sm:px-5">
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-emerald-600" />
          {moving ? "드래그해서 문서를 이동하세요." : "가릴 부분을 드래그하세요."}
          <span className="hidden text-slate-500 lg:inline">스페이스바로 이동 · Ctrl/⌘ + Z로 실행 취소</span>
        </span>
        <span className="hidden sm:inline">
          저장본은 이미지 PDF로 변환되어 검색·복사, 양식 편집, 서명 검증이 불가능합니다.
        </span>
        <span className="sm:hidden">저장 시 전체 페이지가 이미지로 변환됩니다.</span>
      </footer>
    </dialog>
  );
}
