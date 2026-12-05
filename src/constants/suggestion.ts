// Suggestion box — players send ideas from Settings; they land in a
// Google Sheet the developer reads. Anonymous, no Coins (paying per
// suggestion would invite spam), plain language throughout.

/** Apps Script web-app URL suggestions post to (bound to the
 *  "Backyard Spades suggestions" spreadsheet). */
export const SUGGESTION_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbzlBKNSnVSer4tSZbamt0n5t2wi_kENUGMomQegU2szbDkfK5j8lH0nY1qLsM54_XV6zg/exec';

/** Shared token the Apps Script checks before appending a row. */
export const SUGGESTION_TOKEN = 'RB-XdHBZxUyUoPVMeN-lCodgdib07SU7ceJkl3eZZqM';

/** Longest suggestion the box accepts (the script allows 1000; the box
 *  keeps ideas short and readable). */
export const SUGGESTION_MAX = 500;

export const SUGGESTION_HEADING = 'Suggestion box';
export const SUGGESTION_LINE = 'Got an idea for the game? Tell us here. Anonymous, no name attached.';
export const SUGGESTION_PLACEHOLDER = 'Your idea…';
export const SUGGESTION_SENT_LINE = 'Thanks, sent. We read every one.';
export const SUGGESTION_ERROR_LINE = "Couldn't save that on this device. Try again.";
