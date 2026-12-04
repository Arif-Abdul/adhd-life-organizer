/**
 * Google Apps Script web app — append feedback rows to a Google Sheet.
 *
 * Sheet: create a Google Sheet, rename a tab "Feedback" (or it will be
 * created on first POST). Headers are written on first use:
 *   Timestamp | Feature/Page | Feedback | Device
 *
 * Deploy:
 *   Extensions > Apps Script > paste this file > Save >
 *   Deploy > New deployment > Type: Web app >
 *   Execute as: Me > Who has access: Anyone > Deploy >
 *   copy the /exec URL into NEXT_PUBLIC_FEEDBACK_ENDPOINT.
 *
 * Security notes (reviewer caution):
 *   - The Sheet itself is NOT public. Callers only ever touch this endpoint.
 *   - The endpoint is write-only (append). There is no read endpoint, no admin.
 *   - Frontend runs as an anonymous tester; no Google credentials are exposed.
 *   - If abuse becomes a concern, add a shared secret check on e.parameter /
 *     body token here (and have the modal send it). The modal doesn't rewrite.
 *
 * CORS note:
 *   The app sends Content-Type: text/plain;charset=utf-8 (a CORS "simple
 *   request", no preflight) and does not read the response body. The JSON body
 *   is still parsed here from e.postData.contents.
 */

var SHEET_NAME = "Feedback";
var HEADERS = ["Timestamp", "Feature/Page", "Feedback", "Device"];

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try {
        body = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        // Accept form-encoded fallback too.
        body = e.parameter || {};
      }
    } else {
      body = (e && e.parameter) || {};
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
    }

    var timestamp = body.timestamp || new Date().toISOString();
    var feature = body.feature || body.pageName || "";
    var page = body.page || body.url || "";
    var featurePage = feature && page ? feature + " — " + page : feature || page || "";
    var feedback = body.feedback || body.message || body.text || "";
    var device = body.device || body.userAgent || "";

    sheet.appendRow([timestamp, featurePage, feedback, device]);

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function doGet() {
  // Harmless health check; never returns sheet data.
  return json({ ok: true, service: "feedback-append" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
