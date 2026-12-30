import * as XLSX from "xlsx";

export const HEADERS = ["순번", "판매처", "주문번호", "수령인", "제품명", "수량", "휴대전화", "주소"];

export type Store = {
  source: string;
  sheet: string;
  quantityColumn: string;
  recipient: string;
  phone: string;
  address: string;
  items: { product: string; quantity: number }[];
};

export type Shipment = {
  stores: Store[];
  skipped: string[];
  excluded: number;
};

function singleLine(value: string) {
  if (!/[\r\n]|_x000[ad]_/i.test(value)) return value;
  return value.split(/(?:[\r\n]|_x000[ad]_)+/i).map(part => part.trim()).filter(Boolean).join(" ");
}

function text(sheet: XLSX.WorkSheet, key: string) {
  const cell: XLSX.CellObject | undefined = sheet[key];
  return !cell || cell.t === "e" ? "" : singleLine(XLSX.utils.format_cell(cell));
}

export function parseShipment(book: XLSX.WorkBook, source: string): Shipment {
  const result: Shipment = { stores: [], skipped: [], excluded: 0 };
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    const label = `${source} · ${name}`;
    if (!sheet?.["!ref"]) {
      result.skipped.push(`${label} (빈 시트)`);
      continue;
    }
    const keys = Object.keys(sheet).filter(key => /^[A-Z]+\d+$/.test(key));
    const header = keys.find(key => /^B\d+$/.test(key) && text(sheet, key).trim() === "품목");
    if (!header) {
      result.skipped.push(`${label} (품목 표 없음)`);
      continue;
    }
    const headerRow = Number(header.slice(1));
    const quantityHeader = keys.find(key =>
      key.match(/\d+$/)?.[0] === String(headerRow) && text(sheet, key).replace(/\s/g, "") === "출고수량"
    );
    if (!quantityHeader) {
      result.skipped.push(`${label} (출고수량 열 없음)`);
      continue;
    }
    const quantityColumn = quantityHeader.replace(/\d+$/, "");
    const quantityIndex = XLSX.utils.decode_col(quantityColumn);
    const items: Store["items"] = [];
    const rows = new Set<number>();
    for (const key of keys) {
      const { r, c } = XLSX.utils.decode_cell(key);
      if (r < headerRow || (c !== 1 && c !== quantityIndex)) continue;
      const cell: XLSX.CellObject = sheet[key];
      if (cell.f || String(cell.v ?? "").trim()) rows.add(r + 1);
    }
    const orderedRows = [...rows].sort((a, b) => a - b);
    const lastRow = orderedRows.at(-1);
    for (const row of orderedRows) {
      const product = text(sheet, "B" + row);
      const hasProduct = !!product.trim();
      const cell: XLSX.CellObject | undefined = sheet[quantityColumn + row];
      if (/^(총계|합계|소계|총합계)$/.test(product.replace(/\s/g, "")) ||
          (!hasProduct && /^SUM\s*\(/i.test(cell?.f ?? ""))) continue;
      const quantity = Number(cell?.v ?? 0);
      const productCell: XLSX.CellObject | undefined = sheet["B" + row];
      if (row === lastRow && !hasProduct && productCell?.t !== "e" && !productCell?.f &&
          (cell?.t === "n" || cell?.t === "s") && quantity > 0 &&
          quantity === items.reduce((sum, item) => sum + item.quantity, 0)) continue;
      if (cell?.t === "e" || (cell?.f && cell.v == null) || !Number.isSafeInteger(quantity) ||
          quantity < 0 || cell?.t === "b" || (quantity > 0 && !hasProduct)) {
        throw new Error(`${label} · ${row}행의 품목과 출고수량을 확인해 주세요.`);
      }
      if (quantity > 0) items.push({ product, quantity });
      else if (hasProduct) result.excluded++;
    }
    if (!items.length) {
      result.skipped.push(`${label} (출고 품목 없음)`);
      continue;
    }
    function contact(pattern: RegExp) {
      const header = keys.find(key => /^[A-Z]+1$/.test(key) && pattern.test(text(sheet, key).replace(/\s/g, "")));
      return header ? text(sheet, header.slice(0, -1) + "2") : "";
    }
    result.stores.push({
      source, sheet: name, quantityColumn, items,
      recipient: contact(/^(매니저|점장)$/),
      phone: contact(/^(핸드폰번호|휴대전화|휴대폰번호)$/),
      address: text(sheet, "H5"),
    });
  }
  return result;
}

export function shipmentRows(stores: Store[]) {
  let sequence = 0;
  return stores.flatMap(store => {
    const [name, recipient, phone, address] = [store.sheet, store.recipient, store.phone, store.address].map(singleLine);
    return store.items.map(({ product, quantity }) => [
      ++sequence, name, null, recipient, singleLine(product), quantity, phone, address,
    ]);
  });
}

type ShipmentRows = ReturnType<typeof shipmentRows>;

export function startsSeller(rows: ShipmentRows, index: number) {
  return index === 0 || rows[index][1] !== rows[index - 1][1];
}

export async function shipmentWorkbook(rows: ShipmentRows) {
  if (!rows.length || rows.length > 1_048_575) throw new Error("엑셀 한 시트에 저장할 수 있는 행 수를 확인해 주세요.");
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Worksheet", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const widths = [9, 24, 30, 14, 68, 9, 18, 76];
  sheet.addRow(HEADERS);
  rows.forEach((values, index) => {
    const row = sheet.addRow(values);
    const first = startsSeller(rows, index);
    values.forEach((value, col) => {
      if (typeof value !== "string") return;
      const length = value.replace(/[^\x20-\x7e]/g, "aa").length;
      widths[col] = Math.max(widths[col], Math.ceil(length * (first ? 1.12 : 1.05)) + 3);
    });
    if (first) {
      for (let col = 1; col <= HEADERS.length; col++) {
        const cell = row.getCell(col);
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
      }
    }
  });
  widths.forEach((width, i) => { sheet.getColumn(i + 1).width = Math.min(255, width); });
  sheet.autoFilter = `A1:${XLSX.utils.encode_col(HEADERS.length - 1)}${rows.length + 1}`;
  return workbook.xlsx.writeBuffer();
}
