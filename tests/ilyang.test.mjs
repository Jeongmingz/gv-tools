import { test } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseShipment, shipmentRows, shipmentWorkbook } from "../lib/ilyang.ts";

function source({ dji = false, column = "G" } = {}) {
  const sheet = XLSX.utils.aoa_to_sheet([]);
  XLSX.utils.sheet_add_aoa(sheet, [
    [dji ? "점장" : "매니저", "핸드폰번호"],
    ["담당자", "010-0000-1111"],
  ], { origin: dji ? "J1" : "H1" });
  XLSX.utils.sheet_add_aoa(sheet, [["(01234) 테스트 주소  "]], { origin: "H5" });
  XLSX.utils.sheet_add_aoa(sheet, [["품목", "파주재고"], ["상품 A", 100], ["상품 B", 20], ["상품 C", 3]], { origin: "B7" });
  XLSX.utils.sheet_add_aoa(sheet, [["출고 수량"], [2], [0], ["3"], [{ t: "n", f: "SUM(G8:G10)", v: 5 }]], { origin: column + "7" });
  return sheet;
}

test("GV수입과 DJI 출고 품목을 한 시트로 내보내고 값과 빈 열을 유지한다", async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, source(), "김해");
  XLSX.utils.book_append_sheet(book, source({ dji: true, column: "C" }), "(DJI)광교");
  const { stores, excluded } = parseShipment(book, "test.xlsx");
  assert.equal(excluded, 2);
  assert.deepEqual(stores.map(store => store.quantityColumn), ["G", "C"]);
  const bytes = await shipmentWorkbook(shipmentRows(stores));
  const output = XLSX.read(bytes);
  assert.deepEqual(output.SheetNames, ["Worksheet"]);
  const sheet = output.Sheets.Worksheet;
  assert.equal(sheet["!ref"], "A1:H5");
  assert.equal(sheet["!autofilter"].ref, "A1:H5");
  const [header, ...data] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  assert.deepEqual(header, ["순번", "판매처", "주문번호", "수령인", "제품명", "수량", "휴대전화", "주소"]);
  for (const [i, row] of data.entries()) {
    assert.deepEqual(row, [
      i + 1, i < 2 ? "김해" : "(DJI)광교", null, "담당자",
      i % 2 ? "상품 C" : "상품 A", i % 2 ? 3 : 2,
      "010-0000-1111", "(01234) 테스트 주소  ",
    ]);
  }
  assert.equal(shipmentRows(stores.slice(1))[0][0], 1);
});

test("줄바꿈을 공백으로 바꾸고 판매처가 바뀌는 첫 행만 A부터 H까지 강조한다", async () => {
  const book = XLSX.utils.book_new();
  const sheet = source();
  sheet.H5.v = "\r\n주소 1 _x000D_\n 주소 2\r주소 3\n";
  sheet.B8.v = "상품\n상세";
  XLSX.utils.book_append_sheet(book, sheet, "매장 A");
  const [store] = parseShipment(book, "test.xlsx").stores;
  assert.equal(store.address, "주소 1 주소 2 주소 3");
  const rows = shipmentRows([store, store, { ...store, sheet: "매장 B" }]);
  const { default: ExcelJS } = await import("exceljs");
  const result = new ExcelJS.Workbook();
  await result.xlsx.load(await shipmentWorkbook(rows));
  const output = result.getWorksheet("Worksheet");
  assert.equal(output.columnCount, 8);
  assert.equal(output.getCell("E2").value, "상품 상세");
  assert.equal(output.getCell("H2").value, "주소 1 주소 2 주소 3");
  for (let r = 1; r <= 7; r++) {
    const first = r === 2 || r === 6;
    for (let c = 1; c <= 8; c++) {
      const cell = output.getCell(r, c);
      assert.equal(Boolean(cell.font?.bold), first);
      assert.equal(cell.fill?.fgColor?.argb === "FFFFFF00", first);
    }
  }
});

test("빈 시트, 재고표, 수량 제목이 없거나 출고할 품목이 없는 시트는 제외한다", () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "빈 시트");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["상품명", "정상재고"]]), "파주재고");
  const missing = source();
  delete missing.G7;
  XLSX.utils.book_append_sheet(book, missing, "미지정");
  const empty = source();
  empty.G8.v = 0;
  delete empty.G10;
  XLSX.utils.book_append_sheet(book, empty, "출고 없음");
  const { stores, skipped } = parseShipment(book, "test.xlsx");
  assert.equal(stores.length, 0);
  assert.equal(skipped.length, 4);
});

test("마지막 품목이 비고 앞선 출고수량 합계와 일치하는 숫자 행만 제외한다", () => {
  const book = XLSX.utils.book_new();
  const sheet = source();
  sheet.G11 = { t: "n", v: 5 };
  sheet.B12 = { t: "s", v: " " };
  sheet["!ref"] = "A1:J20";
  XLSX.utils.book_append_sheet(book, sheet, "천안");
  const second = source({ column: "C" });
  second.C11 = { t: "n", v: 5 };
  second.B11 = { t: "s", v: "상품 D" };
  XLSX.utils.book_append_sheet(book, second, "하남");

  const { stores, excluded } = parseShipment(book, "test.xlsx");
  assert.deepEqual(stores.map(store => store.items.map(item => item.quantity)), [[2, 3], [2, 3, 5]]);
  assert.equal(excluded, 2);
});

test("합계 불일치, 중간 행의 품목 누락, 품목 셀 오류는 합계로 처리하지 않는다", () => {
  const book = XLSX.utils.book_new();
  const sheet = source();
  XLSX.utils.book_append_sheet(book, sheet, "천안");
  sheet.G11 = { t: "n", v: 6 };
  assert.throws(() => parseShipment(book, "test.xlsx"), /천안 · 11행/);
  sheet.G11 = { t: "n", v: 5 };
  sheet.B11 = { t: "e", v: 23 };
  assert.throws(() => parseShipment(book, "test.xlsx"), /천안 · 11행/);
  delete sheet.B9;
  sheet.G9 = { t: "n", v: 2 };
  assert.throws(() => parseShipment(book, "test.xlsx"), /천안 · 9행/);
});

test("잘못된 수량이 있으면 원본 시트와 행을 알려 준다", () => {
  const book = XLSX.utils.book_new();
  const sheet = source();
  sheet.G8 = { t: "s", v: "확인 필요" };
  XLSX.utils.book_append_sheet(book, sheet, "매장");
  assert.throws(() => parseShipment(book, "test.xlsx"), /매장 · 8행/);
});
