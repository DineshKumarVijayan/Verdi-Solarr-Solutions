/**
 * Partial downloads ("Range: bytes=…") for PDFs. The datasheet viewer then fetches only the parts it needs
 * for the page on screen, instead of waiting for a whole 3-4 MB file on mobile data. A request without
 * Range gets the full file, now advertising "Accept-Ranges: bytes" so the viewer knows it may ask for parts.
 */
export async function withRange(request: Request, full: Response): Promise<Response> {
  const headers = new Headers(full.headers);
  headers.set("Accept-Ranges", "bytes");
  const m = request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || full.status !== 200 || (m[1] === "" && m[2] === "")) return new Response(full.body, { status: full.status, headers });

  const bytes = new Uint8Array(await full.arrayBuffer());
  const size = bytes.length;
  let start: number;
  let end: number;
  if (m[1] === "") {
    // "bytes=-500": the last 500 bytes (where a PDF keeps its index)
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) {
    headers.set("Content-Range", `bytes */${size}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.subarray(start, end + 1), { status: 206, headers });
}
