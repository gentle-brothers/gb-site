/**
 * CSV 파일을 글자로 읽는다. 한국어 엑셀에서 저장한 CSV는 UTF-8이 아니라 EUC-KR(CP949)인 경우가 많아,
 * UTF-8로 읽다가 깨지면 EUC-KR로 다시 읽는다.
 */
export async function readCsvFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('euc-kr').decode(bytes)
  }
}

/** 브라우저에서 파일로 내려받는다. 엑셀이 한글을 바로 읽도록 BOM을 붙인다. */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
