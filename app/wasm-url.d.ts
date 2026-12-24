// Tệp WebAssembly đi kèm bản build, lấy đường dẫn bằng "?url" (bộ đọc QR ở app/quet-ma.tsx).
declare module '*.wasm?url' {
  const duongDan: string;
  export default duongDan;
}
