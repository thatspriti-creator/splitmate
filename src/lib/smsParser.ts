import type { CustomSmsRule, ExpenseCategory, PaymentMode } from '../types/models';

export interface ParsedSmsResult {
  rawSms: string;
  amount: number | null;
  merchant: string;
  paymentMode: PaymentMode;
  date: string; // YYYY-MM-DD
  suggestedCategory: ExpenseCategory;
  accountHint?: string;
  upiHandle?: string;
  accountLabel?: string;
  referenceId?: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface SampleBankSms {
  id: string;
  label: string;
  bank: string;
  mode: PaymentMode;
  text: string;
}

export const SAMPLE_BANK_SMS: SampleBankSms[] = [
  {
    id: 'sms-hdfc-upi',
    label: 'HDFC UPI · Swiggy ₹648',
    bank: 'HDFC Bank',
    mode: 'UPI',
    text: 'Sent Rs.648.00 from HDFC Bank A/c XX4821 to SWIGGY INSTAMART via UPI on 07-12-26. Ref No 634198204112. Not you? Call 18002586161.',
  },
  {
    id: 'sms-sbi-upi',
    label: 'SBI UPI · Zostel Goa ₹4,200',
    bank: 'SBI',
    mode: 'UPI',
    text: 'Dear UPI user A/C X9034 debited by INR 4,200.00 on date 05Dec26 trf to ZOSTEL GOA STAY Refno 433910294812. If not done by u, fwd to 9223008333.',
  },
  {
    id: 'sms-icici-card',
    label: 'ICICI Card · BookMyShow ₹1,180',
    bank: 'ICICI Bank',
    mode: 'Card',
    text: 'INR 1,180.00 spent using ICICI Bank Credit Card XX7712 on 06-Dec-2026 at BOOKMYSHOW IMAX BENGALURU. Avl Limit: INR 1,42,820.00.',
  },
  {
    id: 'sms-axis-bill',
    label: 'Axis Bank · BESCOM Power ₹2,340',
    bank: 'Axis Bank',
    mode: 'Bank',
    text: 'Your Axis Bank A/c XX3190 has been debited with Rs. 2,340.50 on 04-12-2026 towards BESCOM ELECTRICITY BILL via NetBanking Ref AXN8829104.',
  },
  {
    id: 'sms-kotak-shop',
    label: 'Kotak UPI · Decathlon ₹3,499',
    bank: 'Kotak Bank',
    mode: 'UPI',
    text: 'Rs 3,499.00 paid to DECATHLON SPORTS INDIA via UPI/GPay from Kotak A/c XX6620 on 08-12-2026. UPI Ref: 634289100344.',
  },
  {
    id: 'sms-hdfc-vpa',
    label: 'HDFC UPI VPA · Blue Tokai ₹485',
    bank: 'HDFC Bank',
    mode: 'UPI',
    text: 'INR 485.00 debited from HDFC A/c XX4821 on 08-12-2026 to BLUE TOKAI COFFEE via UPI bluetokai@okhdfcbank Ref 634300192841.',
  },
];

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function normalizeMerchantName(raw: string): string {
  const cleaned = raw
    .replace(/\b(ref\s*no|refno|upi\s*ref|upi|via|on\s*date|on|from|using|avl\s*limit|bal).*$/i, '')
    .replace(/[^a-zA-Z0-9&'.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[.\-\s]+$/, '')
    .trim();

  if (!cleaned) return 'Unknown Merchant';

  return cleaned
    .split(' ')
    .map((word) => {
      if (word.length <= 2) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function suggestCategoryFromText(
  text: string,
  customRules: CustomSmsRule[] = []
): ExpenseCategory {
  const lower = text.toLowerCase();

  for (const rule of customRules) {
    const kw = rule.keyword.trim().toLowerCase();
    if (kw && lower.includes(kw)) {
      return rule.category;
    }
  }

  if (
    /(swiggy|zomato|cafe|coffee|starbucks|restaurant|bar|biryani|pizza|burger|dominos|kfc|mcdonald|blinkit|zepto|instamart|bakery|diner|lunch|dinner|snacks|tea|brew|kitchen|food)/.test(
      lower
    )
  ) {
    return 'Food & Dining';
  }
  if (
    /(uber|ola|rapido|indigo|airindia|vistara|makemytrip|goibibo|irctc|zostel|airbnb|hotel|resort|stay|flight|train|metro|petrol|fuel|hpcl|bpcl|iocl|fastag|cab|scooty|rental|goa|trip)/.test(
      lower
    )
  ) {
    return 'Travel & Stay';
  }
  if (
    /(bescom|electricity|power|water|gas|broadband|airtel|jio|vi\s|act\s*fibernet|wifi|rent|maintenance|bill|recharge|dth|tatapower|tata\s*play|utility)/.test(
      lower
    )
  ) {
    return 'Bills & Utilities';
  }
  if (
    /(amazon|flipkart|myntra|ajio|nykaa|decathlon|zara|h&m|ikea|croma|reliance\s*digital|dmart|mart|store|shop|mall|apparel|nike|uniqlo)/.test(
      lower
    )
  ) {
    return 'Shopping';
  }
  if (
    /(bookmyshow|pvr|inox|imax|netflix|spotify|prime\s*video|hotstar|concert|club|bowling|arcade|movie|cinema|gaming|steam|playstation|ticket|fest)/.test(
      lower
    )
  ) {
    return 'Entertainment';
  }

  return 'Others';
}

function parseDateFromSms(sms: string, fallbackIsoDate: string): string {
  // Format: 06-Dec-2026 or 06 Dec 26
  const alphaDate = sms.match(/\b(\d{1,2})[\s\-/](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s\-/]?(\d{2,4})\b/i);
  if (alphaDate) {
    const day = alphaDate[1].padStart(2, '0');
    const month = MONTHS[alphaDate[2].slice(0, 3).toLowerCase()];
    const yearRaw = alphaDate[3];
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    if (month) return `${year}-${month}-${day}`;
  }

  // Format: 05Dec26 (SBI compact)
  const compactDate = sms.match(/\b(\d{2})(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(\d{2,4})\b/i);
  if (compactDate) {
    const day = compactDate[1];
    const month = MONTHS[compactDate[2].toLowerCase()];
    const year = compactDate[3].length === 2 ? `20${compactDate[3]}` : compactDate[3];
    if (month) return `${year}-${month}-${day}`;
  }

  // Format: YYYY-MM-DD
  const isoDate = sms.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoDate) {
    return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
  }

  // Format: DD-MM-YYYY or DD/MM/YY
  const numericDate = sms.match(/\b(\d{1,2})[\-/](\d{1,2})[\-/](\d{2,4})\b/);
  if (numericDate) {
    const day = numericDate[1].padStart(2, '0');
    const month = numericDate[2].padStart(2, '0');
    const yearRaw = numericDate[3];
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  return fallbackIsoDate;
}

export function parseBankSms(
  rawSms: string,
  fallbackDate = '2026-12-08',
  customRules: CustomSmsRule[] = []
): ParsedSmsResult {
  const sms = rawSms.trim();

  // 1. Extract Amount (Rs., INR, ₹)
  let amount: number | null = null;
  const amountPatterns = [
    /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /(?:debited\s*by|spent|paid|sent)\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:inr|rs\.?)/i,
  ];

  for (const pattern of amountPatterns) {
    const match = sms.match(pattern);
    if (match?.[1]) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0) {
        amount = Math.round(parsed * 100) / 100;
        break;
      }
    }
  }

  // 2. Payment Mode Detection
  let paymentMode: PaymentMode = 'Bank';
  if (/\b(upi|vpa|gpay|phonepe|paytm|bhim|cred\s*upi)\b/i.test(sms) || /[a-z0-9._-]+@[a-z]{2,}/i.test(sms)) {
    paymentMode = 'UPI';
  } else if (/\b(credit\s*card|debit\s*card|card\s*x+|visa|mastercard|rupay|pos)\b/i.test(sms)) {
    paymentMode = 'Card';
  } else if (/\b(netbanking|neft|imps|rtgs|a\/c|account|bank)\b/i.test(sms)) {
    paymentMode = 'Bank';
  } else if (/\bcash\b/i.test(sms)) {
    paymentMode = 'Cash';
  }

  // 3. Extract Merchant / Recipient
  let merchant = 'Unknown Merchant';
  const merchantPatterns = [
    /(?:trf\s*to|paid\s*to|sent\s*to|to)\s+([A-Za-z0-9&'.\-\s]{2,42}?)(?=\s+(?:via|on|ref|upi|from|\.|if\s*not)|$)/i,
    /(?:at)\s+([A-Za-z0-9&'.\-\s]{2,42}?)(?=\s+(?:on|via|avl|bal|ref|\.)|$)/i,
    /(?:towards|for)\s+([A-Za-z0-9&'.\-\s]{2,42}?)(?=\s+(?:via|on|ref|from|\.)|$)/i,
    /(?:info[:\s]+(?:upi\/)?[a-z0-9]+\/)([A-Za-z0-9&'.\-\s]{2,36})/i,
  ];

  for (const pattern of merchantPatterns) {
    const match = sms.match(pattern);
    if (match?.[1]) {
      const candidate = normalizeMerchantName(match[1]);
      if (candidate !== 'Unknown Merchant' && !/^(hdfc|sbi|icici|axis|kotak)\s*bank$/i.test(candidate)) {
        merchant = candidate;
        break;
      }
    }
  }

  // 4. Date
  const date = parseDateFromSms(sms, fallbackDate);

  // 5. Masked Account / Card / UPI Handle & Reference ID
  const cardMatch = sms.match(/(?:credit\s*card|debit\s*card|card)\s*(?:no\.?\s*)?(x{1,4}\d{3,4}|\*{2,4}\d{3,4})/i);
  const acctMatch = sms.match(/(?:a\/c|account)\s*(?:no\.?\s*)?(x{1,4}\d{3,4}|\*{2,4}\d{3,4})/i);
  const upiHandleMatch = sms.match(/\b([a-zA-Z0-9._-]{2,32}@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|sbi|hdfcbank|icici|axisbank|kotak))\b/i);

  const accountHint = (cardMatch?.[1] ?? acctMatch?.[1])?.toUpperCase();
  const upiHandle = upiHandleMatch?.[1]?.toLowerCase();

  let accountLabel: string | undefined;
  if (cardMatch?.[1]) {
    accountLabel = `Card ${cardMatch[1].toUpperCase()}`;
  } else if (acctMatch?.[1]) {
    accountLabel = `Acct ${acctMatch[1].toUpperCase()}`;
  }
  if (upiHandle) {
    accountLabel = accountLabel ? `${accountLabel} · ${upiHandle}` : `UPI ${upiHandle}`;
  } else if (!accountLabel && paymentMode === 'UPI') {
    accountLabel = 'UPI Linked Account';
  }

  const refMatch = sms.match(/(?:ref\s*(?:no\.?|id)?|refno|upi\s*ref)[:\s#-]*([A-Za-z0-9]{6,20})/i);
  const referenceId = refMatch?.[1];

  // 6. Suggested Category (custom rules first)
  const suggestedCategory = suggestCategoryFromText(`${merchant} ${sms}`, customRules);

  // 7. Confidence
  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (amount !== null && merchant !== 'Unknown Merchant') {
    confidence = 'high';
  } else if (amount !== null) {
    confidence = 'medium';
  }

  return {
    rawSms: sms,
    amount,
    merchant,
    paymentMode,
    date,
    suggestedCategory,
    accountHint,
    upiHandle,
    accountLabel,
    referenceId,
    confidence,
  };
}
