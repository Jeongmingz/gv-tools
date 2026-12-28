import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Mask, Masks } from "@/lib/pdf-mask";
import PageCanvas from "./PageCanvas";

type Props = {
  pdf: PDFDocumentProxy;
  page: number;
  masks: Masks;
  navigate: (page: number) => void;
};

function Thumbnail({ pdf, number, masks }: { pdf: PDFDocumentProxy; number: number; masks: Mask[] }) {
  const box = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={box} className="flex h-[120px] w-[94px] items-center justify-center">
      {visible && <PageCanvas pdf={pdf} number={number} masks={masks} />}
    </span>
  );
}

export default function Pages({ pdf, page, masks, navigate }: Props) {
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    rail.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [page]);
  return (
    <aside
      aria-label="페이지 목록"
      ref={rail}
      className="w-40 shrink-0 overflow-y-auto overscroll-contain border-r border-slate-200 bg-slate-50 py-3"
    >
      {Array.from({ length: pdf.numPages }, (_, i) => {
        const number = i + 1;
        const areas = masks[number] ?? [];
        return (
          <button
            key={number}
            type="button"
            aria-current={page === number ? "page" : undefined}
            aria-label={`${number}페이지로 이동, 마스킹 ${areas.length}개`}
            className="group mx-auto mb-2 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-transparent p-2 text-xs font-medium text-slate-600 hover:bg-slate-100 aria-[current=page]:border-emerald-500 aria-[current=page]:bg-emerald-50 aria-[current=page]:text-emerald-800"
            onClick={() => navigate(number)}
          >
            <Thumbnail pdf={pdf} number={number} masks={areas} />
            <span>
              {number}
              {areas.length > 0 && (
                <span className="ml-1.5 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {areas.length}개
                </span>
              )}
            </span>
          </button>
        );
      })}
    </aside>
  );
}
