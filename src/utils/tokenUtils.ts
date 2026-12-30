export function normalizeAccessToken(rawToken?: string | null): string {
  if (!rawToken) return "";

  let cleaned = rawToken.trim();
  // Loại bỏ dấu ngoặc kép/đơn bọc ngoài nếu người dùng copy cả chuỗi quoted
  cleaned = cleaned.replace(/^["']+|["']+$/g, "").trim();
  // Loại bỏ tiền tố tên header nếu người dùng copy nguyên dòng "Authorization: ..."
  cleaned = cleaned.replace(/^authorization\s*:\s*/i, "").trim();
  // Loại bỏ một hoặc nhiều tiền tố "Bearer " ở đầu (không phân biệt hoa/thường)
  cleaned = cleaned.replace(/^(?:bearer\s+)+/i, "").trim();
  // Loại bỏ ngoặc bọc quanh token (ví dụ: Bearer "eyJ...") và ký tự xuống dòng
  cleaned = cleaned
    .replace(/^["']+|["']+$/g, "")
    .replace(/[\r\n]+/g, "")
    .trim();

  if (!cleaned || /^bearer$/i.test(cleaned)) {
    return "";
  }

  return cleaned;
}

export function buildAuthorizationHeader(
  rawToken?: string | null,
): string | undefined {
  const cleanToken = normalizeAccessToken(rawToken);
  return cleanToken ? `Bearer ${cleanToken}` : undefined;
}
