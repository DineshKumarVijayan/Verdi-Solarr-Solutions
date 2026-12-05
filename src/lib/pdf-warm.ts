/**
 * Start loading the PDF viewer (and its background engine) before it is needed, so "Preview PDF" or a
 * datasheet opens almost at once. Called when someone is about to need it (hover/touch on a datasheet
 * button, or while a quotation is open), never on ordinary page loads, so visitors who never open a
 * PDF do not spend mobile data on it.
 */
let warming: Promise<unknown> | null = null;
export function warmPdfViewer() {
  warming ??= import("../components/PdfViewer").catch(() => (warming = null));
}
