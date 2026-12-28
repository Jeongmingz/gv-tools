"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { openPdf } from "@/lib/pdf-mask";
import PdfEditor from "./PdfEditor";

type Session = {
  pdf: PDFDocumentProxy;
  filename: string;
  signal: AbortSignal;
};

export default function PdfMaskPage() {
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => controller.current?.abort(), []);

  async function load(files: FileList | null) {
    if (!files?.length || controller.current) return;
    const file = files[0];
    if (files.length !== 1 || !/\.pdf$/i.test(file.name)) {
      setError("PDF 파일을 한 개만 선택해 주세요.");
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    try {
      const pdf = await openPdf(file, request.signal);
      if (!request.signal.aborted) setSession({ pdf, filename: file.name, signal: request.signal });
    } catch (reason) {
      if (request.signal.aborted) return;
      setError(
        reason instanceof Error && reason.name === "PasswordException"
          ? "암호로 보호된 PDF입니다. 암호가 해제된 사본을 선택해 주세요."
          : "PDF를 열지 못했습니다. 파일이 손상되었거나 올바른 PDF가 아닙니다.",
      );
      request.abort();
      controller.current = null;
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      className={`mx-auto w-full max-w-6xl px-4 text-slate-900 sm:px-6 ${session ? "py-3 sm:py-6" : "py-8 sm:py-12"}`}
    >
      <div className={`flex-wrap items-center justify-between gap-3 ${session ? "hidden sm:flex" : "flex"}`}>
        <h1 className="text-3xl font-semibold tracking-tight">PDF 마스킹</h1>
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
          </svg>
          파일은 이 브라우저에서만 처리됩니다
        </span>
      </div>
      <p className="text-sm leading-relaxed break-keep text-slate-600 sm:mt-3 sm:text-base">
        {session
          ? "가릴 부분을 드래그하세요. ‘이동’으로 화면을 움직일 수 있습니다."
          : "PDF에서 가릴 부분을 드래그해 검은색으로 지우고 새 파일로 저장하세요."}
      </p>
      {session ? (
        <PdfEditor
          {...session}
          onClose={() => {
            controller.current?.abort();
            controller.current = null;
            setSession(null);
          }}
        />
      ) : (
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <input
            ref={input}
            type="file"
            hidden
            accept=".pdf,application/pdf"
            aria-label="PDF 파일"
            onChange={(event) => {
              void load(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => input.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void load(event.dataTransfer.files);
            }}
            className={`flex w-full cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-16 transition hover:border-emerald-500 hover:bg-emerald-50/50 disabled:cursor-wait sm:py-20 [&>*]:pointer-events-none ${dragging ? "border-emerald-500 bg-emerald-50" : "border-slate-300 bg-slate-50/50"}`}
          >
            <svg width="72" height="80" viewBox="0 0 72 80" fill="none" aria-hidden="true">
              <rect x="4" y="11" width="50" height="64" rx="7" fill="#d1fae5" transform="rotate(-7 4 11)" />
              <path
                d="M19 5h27l15 15v46a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V11a6 6 0 0 1 6-6Z"
                fill="white"
                stroke="#059669"
                strokeWidth="2"
              />
              <path
                d="M46 5v10a5 5 0 0 0 5 5h10M23 28h16m-16 15h28M23 59h14"
                stroke="#059669"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path d="M22 33h27v6H22zm7 15h23v6H29z" fill="#0f172a" />
            </svg>
            <span className="mt-5 text-lg font-semibold">
              {loading ? "PDF를 여는 중…" : "PDF 파일을 여기에 놓으세요"}
            </span>
            <span className="mt-2 text-sm text-slate-500">
              여러 페이지가 있는 PDF도 한 번에 작업할 수 있습니다.
            </span>
            <span className="mt-6 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm">
              PDF 파일 선택
            </span>
          </button>
          {error && (
            <p role="alert" className="mt-4 text-center text-sm text-red-700">
              {error}
            </p>
          )}
          <p className="mt-5 text-center text-sm leading-relaxed break-keep text-slate-500">
            원본은 그대로 유지됩니다. 저장본은 모든 페이지가 이미지로 바뀌어 텍스트 검색과 복사가
            불가능합니다.
          </p>
        </section>
      )}
    </main>
  );
}
