// Reads a Nigerian bank alert e-mail (Providus, Globus and most others) without AI.
// They all print labelled fields: Amount, Description/Narration, Date, Balance, Account Number.

const money = (s: string | undefined) => {
  if (!s) return null;
  const m = s.replace(/[,\s]/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function toIso(s: string | undefined): string | null {
  if (!s) return null;
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})[-\s/.]([A-Za-z]{3})[A-Za-z]*[-\s/.,]+(\d{2,4})/);
  if (m && MONTHS[m[2].toLowerCase()]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

export type ParsedAlert = { type: 'credit' | 'debit'; amount: number; date: string | null; narration: string; balance: number | null; account: string; ref: string };

export function parseAlert(subject: string, text: string): ParsedAlert | null {
  // Providus writes "*Amount* NGN 5,000.00 *Narration* …" all on one line: put each *Label* on its own line.
  const t = text.replace(/\r/g, '').replace(/\*([A-Za-z][A-Za-z /.&()-]{1,40}?)\*\s*:?\s*/g, '\n$1: ').replace(/[ \t]+/g, ' ');
  // "Label: value" or "Label value" on its own line, or label and value on separate lines.
  const field = (...labels: string[]) => {
    for (const l of labels) {
      const re = new RegExp(`(?:^|\\n)\\s*${l}\\s*[:\\-]?\\s*(?:\\n\\s*)?([^\\n]+)`, 'i');
      const m = t.match(re);
      if (m && m[1].trim()) return m[1].trim();
    }
    return '';
  };
  const typeWord = `${subject} ${field('Transaction Type', 'Txn Type', 'Type')}`;
  const type = /\bcredit|\bcr\b/i.test(typeWord) ? 'credit' : /\bdebit|\bdr\b/i.test(typeWord) ? 'debit' : null;
  const amount = money(field('Amount', 'Transaction Amount', 'Txn Amount', 'Amt'));
  if (!type || !amount || amount <= 0) return null;
  return {
    type,
    amount,
    date: toIso(field('Value Date', 'Transaction Date', 'Txn Date', 'Date', 'Date and Time', 'Transaction Time', 'Time')),
    narration: field('Description', 'Narration', 'Narrative', 'Remarks', 'Details', 'Transaction Details').slice(0, 500),
    balance: money(field('Available Balance', 'Avail Bal', 'Current Balance', 'Cleared Balance', 'Balance')),
    account: field('Account Number', 'Account No', 'Acct No', 'Account').replace(/[^\dX*•]/gi, ''),
    ref: field('Reference', 'Ref', 'Document Number', 'Transaction Ref', 'Session ID').slice(0, 80),
  };
}
