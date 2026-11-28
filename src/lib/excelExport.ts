import { StudentData } from '@/types/student';
import {
  ROLE_KO,
  ATTACK_KO,
  DEFENSE_KO,
  SCHOOL_KO,
  formatSkillValue,
  formatGradeText,
  formatEquipmentSummary,
  getStudentTalent,
} from '@/lib/labels';

// CRC32 룩업 테이블 (표준 PKZIP / ECMA-376 OpenXML 압축 아카이브 생성용)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16LE(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

/**
 * 외부 라이브러리 없이 브라우저 네이티브로 표준 ZIP(PKZIP Store) 바이너리를 생성합니다.
 */
function buildZipArchive(files: { path: string; content: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const entries = files.map((f) => {
    const nameBytes = encoder.encode(f.path);
    const dataBytes = encoder.encode(f.content);
    const crc = crc32(dataBytes);
    return { nameBytes, dataBytes, crc };
  });

  let localTotalSize = 0;
  let centralTotalSize = 0;
  for (const e of entries) {
    localTotalSize += 30 + e.nameBytes.length + e.dataBytes.length;
    centralTotalSize += 46 + e.nameBytes.length;
  }

  const totalSize = localTotalSize + centralTotalSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  let localOffset = 0;
  const localHeaderOffsets: number[] = [];

  for (const e of entries) {
    localHeaderOffsets.push(localOffset);
    writeUint32LE(view, localOffset, 0x04034b50); // Local file header signature
    writeUint16LE(view, localOffset + 4, 20); // Version needed to extract (2.0)
    writeUint16LE(view, localOffset + 6, 0x0800); // UTF-8 filename flag
    writeUint16LE(view, localOffset + 8, 0); // Compression method: 0 (STORE)
    writeUint16LE(view, localOffset + 10, 0); // Mod time
    writeUint16LE(view, localOffset + 12, 0x599c); // Mod date
    writeUint32LE(view, localOffset + 14, e.crc);
    writeUint32LE(view, localOffset + 18, e.dataBytes.length);
    writeUint32LE(view, localOffset + 22, e.dataBytes.length);
    writeUint16LE(view, localOffset + 26, e.nameBytes.length);
    writeUint16LE(view, localOffset + 28, 0); // Extra length
    out.set(e.nameBytes, localOffset + 30);
    out.set(e.dataBytes, localOffset + 30 + e.nameBytes.length);
    localOffset += 30 + e.nameBytes.length + e.dataBytes.length;
  }

  const centralStart = localOffset;
  let centralOffset = centralStart;

  entries.forEach((e, idx) => {
    writeUint32LE(view, centralOffset, 0x02014b50); // Central directory file header signature
    writeUint16LE(view, centralOffset + 4, 20); // Version made by
    writeUint16LE(view, centralOffset + 6, 20); // Version needed
    writeUint16LE(view, centralOffset + 8, 0x0800); // UTF-8 flag
    writeUint16LE(view, centralOffset + 10, 0); // Method: STORE
    writeUint16LE(view, centralOffset + 12, 0);
    writeUint16LE(view, centralOffset + 14, 0x599c);
    writeUint32LE(view, centralOffset + 16, e.crc);
    writeUint32LE(view, centralOffset + 20, e.dataBytes.length);
    writeUint32LE(view, centralOffset + 24, e.dataBytes.length);
    writeUint16LE(view, centralOffset + 28, e.nameBytes.length);
    writeUint16LE(view, centralOffset + 30, 0); // Extra length
    writeUint16LE(view, centralOffset + 32, 0); // Comment length
    writeUint16LE(view, centralOffset + 34, 0); // Disk number
    writeUint16LE(view, centralOffset + 36, 0); // Internal attrs
    writeUint32LE(view, centralOffset + 38, 0); // External attrs
    writeUint32LE(view, centralOffset + 42, localHeaderOffsets[idx]);
    out.set(e.nameBytes, centralOffset + 46);
    centralOffset += 46 + e.nameBytes.length;
  });

  // End of central directory record (EOCD)
  writeUint32LE(view, centralOffset, 0x06054b50);
  writeUint16LE(view, centralOffset + 4, 0);
  writeUint16LE(view, centralOffset + 6, 0);
  writeUint16LE(view, centralOffset + 8, entries.length);
  writeUint16LE(view, centralOffset + 10, entries.length);
  writeUint32LE(view, centralOffset + 12, centralTotalSize);
  writeUint32LE(view, centralOffset + 16, centralStart);
  writeUint16LE(view, centralOffset + 20, 0);

  return out;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 열 번호(0-based)를 엑셀 알파벳 열 주소(A, B, ..., Z, AA, AB...)로 변환
 */
function colIndexToLetter(colIdx: number): string {
  let n = colIdx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * 한글(전각 2.1폭) 및 영문/숫자(1.1폭) 기준으로 엑셀 열 너비를 계산합니다.
 */
function calcVisualWidth(str: string): number {
  let w = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // 한글 음절, 자모, CJK 한자/기호 등 전각 문자
    if (code >= 0x1100) {
      w += 2.15;
    } else {
      w += 1.1;
    }
  }
  return w;
}

type CellValue = string | number;

/**
 * 요청 사양에 맞춘 엑셀(.xlsx) 내보내기:
 * 1) 불필요 열(영문명, 스킬요약, 능력개방 요약) 제거
 * 2) 모든 열 글자 잘림 없는 자동 너비 맞춤 (<cols>)
 * 3) 1행 헤더 전체 자동 필터(AutoFilter ▼) 및 상단 1행 틀 고정 적용
 */
export function downloadStudentRosterXlsx(students: StudentData[]): void {
  const headers: string[] = [
    '이름',
    '학원',
    '역할',
    '공격속성',
    '방어장갑',
    '레벨',
    '성급',
    '무기레벨',
    'EX',
    '기본',
    '강화',
    '서브',
    '개방_체력',
    '개방_공격',
    '개방_치유',
    '장비',
    '애용품',
    '인연랭크',
  ];

  const toSkillCell = (val: number, isEx: boolean): CellValue => {
    const formatted = formatSkillValue(val, isEx);
    return formatted === 'M' ? 'M' : val;
  };

  const rows: CellValue[][] = students.map((s) => {
    const tl = getStudentTalent(s);
    return [
      s.name,
      SCHOOL_KO[s.school] || '기타',
      ROLE_KO[s.role] || s.role,
      ATTACK_KO[s.attackType] || s.attackType,
      DEFENSE_KO[s.defenseType] || s.defenseType,
      s.level,
      formatGradeText(s),
      s.weaponStar > 0 && s.weaponLevel > 0 ? s.weaponLevel : '-',
      toSkillCell(s.skills.ex, true),
      toSkillCell(s.skills.basic, false),
      toSkillCell(s.skills.enhanced, false),
      toSkillCell(s.skills.sub, false),
      tl.hp,
      tl.atk,
      tl.heal,
      formatEquipmentSummary(s.equipment, ' / '),
      s.favoriteItemTier > 0 ? `T${s.favoriteItemTier}` : '-',
      s.bond,
    ];
  });

  // 각 열별 최적 너비 계산 (1행 필터 드롭다운 화살표 [▼] 공간 +4.8 여유분 확보)
  const colWidths = headers.map((headerText, colIdx) => {
    let maxDataW = 0;
    for (const row of rows) {
      const cellStr = String(row[colIdx] ?? '');
      const cw = calcVisualWidth(cellStr) + 3.2;
      if (cw > maxDataW) maxDataW = cw;
    }
    const headerW = calcVisualWidth(headerText) + 5.2;
    return Math.min(40, Math.max(9.5, Math.ceil(Math.max(headerW, maxDataW) * 10) / 10));
  });

  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  // 1행 헤더 XML (스타일 s="1")
  const headerCellsXml = headers
    .map((h, colIdx) => {
      const cellRef = `${colIndexToLetter(colIdx)}1`;
      return `<c r="${cellRef}" t="inlineStr" s="1"><is><t>${escapeXml(h)}</t></is></c>`;
    })
    .join('');

  // 데이터 행 XML (이름/장비는 좌측·중앙 정렬 구분: 이름(col 0)은 좌측 s="3", 나머지는 중앙 s="2")
  const dataRowsXml = rows
    .map((row, rowIdx) => {
      const excelRowNum = rowIdx + 2;
      const cellsXml = row
        .map((val, colIdx) => {
          const cellRef = `${colIndexToLetter(colIdx)}${excelRowNum}`;
          const styleIdx = colIdx === 0 ? 3 : 2;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${cellRef}" s="${styleIdx}"><v>${val}</v></c>`;
          }
          return `<c r="${cellRef}" t="inlineStr" s="${styleIdx}"><is><t>${escapeXml(String(val))}</t></is></c>`;
        })
        .join('');
      return `<row r="${excelRowNum}" ht="19" customHeight="1">${cellsXml}</row>`;
    })
    .join('');

  const lastColLetter = colIndexToLetter(headers.length - 1);
  const lastRowNum = Math.max(1, rows.length + 1);
  const filterRange = `A1:${lastColLetter}${lastRowNum}`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A2" sqref="A2"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="19"/>
  <cols>${colsXml}</cols>
  <sheetData>
    <row r="1" ht="24" customHeight="1">${headerCellsXml}</row>
    ${dataRowsXml}
  </sheetData>
  <autoFilter ref="${filterRange}"/>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font>
      <sz val="10"/>
      <color rgb="FF1E2D40"/>
      <name val="맑은 고딕"/>
      <charset val="129"/>
    </font>
    <font>
      <b/>
      <sz val="10"/>
      <color rgb="FFFFFFFF"/>
      <name val="맑은 고딕"/>
      <charset val="129"/>
    </font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FF1F344D"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD5E4F2"/></left>
      <right style="thin"><color rgb="FFD5E4F2"/></right>
      <top style="thin"><color rgb="FFD5E4F2"/></top>
      <bottom style="thin"><color rgb="FFD5E4F2"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="학생육성현황" sheetId="1" r:id="rId1"/>
  </sheets>
  <definedNames>
    <definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'학생육성현황'!$A$1:$${lastColLetter}$${lastRowNum}</definedName>
  </definedNames>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const zipBytes = buildZipArchive([
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'xl/workbook.xml', content: workbookXml },
    { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { path: 'xl/styles.xml', content: stylesXml },
    { path: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);

  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `블루아카이브_학생현황_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
