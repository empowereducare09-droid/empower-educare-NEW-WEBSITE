import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type {
  CertificateDetailDto,
  WorkshopCertificateDto,
} from '../admin/types';
import { formatDateTime } from '../admin/utils/formatDateTime';
import { BRAND_CONTACT } from '../data/brandConfig';

/**
 * EMPOWER EDUCARE — PAPERLESS PDF EXPORT, ISOLATED PRINT & WHATSAPP RECEIPT SHARING
 *
 * - Generates clean A4 vector PDFs client-side via jsPDF (zero raw HTML injection,
 *   zero window.open popups, 100% compatible with sandboxed iframes).
 * - Provides print-isolated window.print() orchestration via body.ee-print-isolated.
 * - Formats Indian Rupee amounts in words (Lakhs / Crores) and builds sanitized
 *   WhatsApp payment receipt confirmation links.
 */

export const EMPOWER_INSTITUTE_INVOICE_META = {
  legalName: 'EMPOWER EDUCARE INDIA PVT. LTD.',
  tagline: 'Empowering Careers Since 2003 · Computer, Accounting, Digital & AI Education',
  address: 'Nichibagh, Varanasi, Uttar Pradesh, India',
  phoneDisplay: '+91 8081211830',
  whatsappDisplay: BRAND_CONTACT.primaryWhatsApp.display,
  sacCode: '999293',
  signatoryName: 'Ashish Verma',
  signatoryTitle: 'Founder & Director',
  signatoryOrg: 'For Empower Educare India Pvt. Ltd.',
  website: 'www.empowereducare.in',
  verifyOriginFallback: 'https://empowereducare.in',
  accreditations: [
    { code: 'ISO 9001:2015', sub: 'Quality Certified' },
    { code: 'IAF', sub: 'Accredited Body' },
    { code: 'MCA', sub: 'Govt. of India Reg.' },
    { code: 'MSME', sub: 'Udyam Registered' },
  ],
} as const;

const ONES = [
  '',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
] as const;

const TENS = [
  '',
  '',
  'TWENTY',
  'THIRTY',
  'FORTY',
  'FIFTY',
  'SIXTY',
  'SEVENTY',
  'EIGHTY',
  'NINETY',
] as const;

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n] ?? '';
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit > 0 ? `${TENS[ten]} ${ONES[unit]}` : (TENS[ten] ?? '');
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundred > 0) {
    parts.push(`${ONES[hundred]} HUNDRED`);
  }
  if (rem > 0) {
    parts.push(twoDigitsToWords(rem));
  }
  return parts.join(' ');
}

/**
 * Converts a non-negative INR integer amount to official Indian Rupee words.
 * Example: 1200 -> "RUPEES ONE THOUSAND TWO HUNDRED ONLY"
 */
export function amountToIndianWords(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (safe === 0) {
    return 'RUPEES ZERO ONLY';
  }

  const parts: string[] = [];
  const crore = Math.floor(safe / 10000000);
  const lakh = Math.floor((safe % 10000000) / 100000);
  const thousand = Math.floor((safe % 100000) / 1000);
  const rest = safe % 1000;

  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} CRORE`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} LAKH`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} THOUSAND`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return `RUPEES ${parts.join(' ')} ONLY`;
}

/**
 * Formats an Indian financial/academic session label (April–March) for a date.
 * Example: Nov 2026 -> "2026-27"
 */
export function deriveAcademicSession(isoDate?: string | null): string {
  const dt = isoDate ? new Date(isoDate) : new Date();
  const safeDate = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const year = safeDate.getFullYear();
  const month = safeDate.getMonth(); // 0-indexed (3 = April)
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

/**
 * Derives an executive invoice number alongside the immutable receipt code.
 * Example: RCP-2026-00001 -> EE/INV/2026/00001
 */
export function deriveInvoiceReference(receiptNumber: string): string {
  const match = /^RCP-(\d{4})-(\d+)$/i.exec(receiptNumber.trim());
  if (match) {
    return `EE/INV/${match[1]}/${match[2]}`;
  }
  return `EE/INV/${receiptNumber.replace(/[^A-Z0-9-]/gi, '').toUpperCase()}`;
}

export function formatInrPlain(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}

export function formatInrSymbol(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `₹${safe.toLocaleString('en-IN')}`;
}

/**
 * Normalizes an Indian mobile number to 12-digit E.164 format (91XXXXXXXXXX) for wa.me links.
 */
export function sanitizeIndianMobileForWhatsApp(
  mobile?: string | null
): string | null {
  if (!mobile) return null;
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]\d{9}$/.test(digits)) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return null;
}

export interface WhatsAppReceiptShareInput {
  readonly studentMobile?: string | null;
  readonly receiptNumber: string;
  readonly invoiceNumber?: string;
  readonly studentName: string;
  readonly studentCode: string;
  readonly courseTitle: string;
  readonly amountPaidInr: number;
  readonly balanceDueInr: number;
  readonly paymentModeLabel: string;
  readonly paymentDateIso: string;
  readonly transactionRef?: string | null;
  readonly isVoided?: boolean;
}

export function buildWhatsAppReceiptShareUrl(
  input: WhatsAppReceiptShareInput
): string {
  const e164 = sanitizeIndianMobileForWhatsApp(input.studentMobile);
  const invoiceNo =
    input.invoiceNumber ?? deriveInvoiceReference(input.receiptNumber);
  const istTimestamp = formatDateTime(input.paymentDateIso);
  const statusLine = input.isVoided
    ? 'Status: VOIDED / SUPERSEDED RECEIPT'
    : input.balanceDueInr <= 0
      ? 'Payment Status: Paid in Full'
      : 'Payment Status: Confirmed (Partial / Installment)';

  const lines = [
    `*${EMPOWER_INSTITUTE_INVOICE_META.legalName}*`,
    'Official Course Fee Payment Confirmation',
    '────────────────────────',
    `Receipt No.: ${input.receiptNumber}`,
    `Invoice Ref.: ${invoiceNo}`,
    `Student Name: ${input.studentName}`,
    `Student ID: ${input.studentCode}`,
    `Course / Program: ${input.courseTitle}`,
    `Payment Mode: ${input.paymentModeLabel}`,
    ...(input.transactionRef ? [`UTR / Ref.: ${input.transactionRef}`] : []),
    `Amount Paid: ${formatInrSymbol(input.amountPaidInr)}`,
    `Balance Due: ${formatInrSymbol(Math.max(0, input.balanceDueInr))}`,
    statusLine,
    `Date & Time (IST): ${istTimestamp}`,
    '────────────────────────',
    `SAC Code: ${EMPOWER_INSTITUTE_INVOICE_META.sacCode} · ${EMPOWER_INSTITUTE_INVOICE_META.address}`,
    `Verified digital receipt issued by Empower Educare Master Admin System. Helpline: ${EMPOWER_INSTITUTE_INVOICE_META.phoneDisplay}`,
  ];

  const encodedText = encodeURIComponent(lines.join('\n'));
  return e164
    ? `https://wa.me/${e164}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

/**
 * Triggers isolated A4 printing targeting the element marked `.ee-print-root`.
 * Works reliably inside sandboxed iframes without calling window.open().
 */
export function triggerIsolatedPrint(targetElement?: HTMLElement | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const addedRootClass =
    Boolean(targetElement) && !targetElement!.classList.contains('ee-print-root');

  if (addedRootClass && targetElement) {
    targetElement.classList.add('ee-print-root');
  }

  document.body.classList.add('ee-print-isolated');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('ee-print-isolated');
    if (addedRootClass && targetElement) {
      targetElement.classList.remove('ee-print-root');
    }
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  // Safety cleanup in case afterprint does not fire in certain browser/iframe contexts
  window.setTimeout(cleanup, 1500);

  if (typeof window.print === 'function') {
    window.print();
  } else {
    cleanup();
  }
}

let cachedLogoDataUrl: string | null | undefined;

async function loadLogoPngDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) {
    return cachedLogoDataUrl;
  }
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    cachedLogoDataUrl = null;
    return null;
  }
  try {
    const res = await fetch('/images/empower-educare-logo.png');
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

function sanitizeFileSlug(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Document';
}

export interface PdfReceiptInstallmentItem {
  readonly installmentNumber: number;
  readonly label: string;
  readonly dueDate: string;
  readonly paidDate: string | null;
  readonly amountInr: number;
  readonly paidAmountInr: number;
  readonly remainingAmountInr: number;
  readonly status: string;
}

export interface PdfReceiptInstallmentSummary {
  readonly isInstallmentPlan: boolean;
  readonly paymentPlanType: 'One-Time' | 'Installments';
  readonly totalInstallments: number;
  readonly currentInstallmentNumber: number | null;
  readonly currentInstallmentLabel: string | null;
  readonly dueDate: string | null;
  readonly paidDate: string | null;
  readonly amountPaidTowardsInstallmentInr: number;
  readonly remainingInCurrentInstallmentInr: number;
  readonly nextDueDate: string | null;
  readonly nextDueAmountInr: number;
  readonly schedule: readonly PdfReceiptInstallmentItem[];
}

export interface CourseFeeInvoicePdfData {
  readonly receiptNumber: string;
  readonly invoiceNumber: string;
  readonly paymentDateIso: string;
  readonly sessionLabel: string;
  readonly studentName: string;
  readonly guardianName?: string | null;
  readonly studentAddress?: string | null;
  readonly studentMobile?: string | null;
  readonly studentEmail?: string | null;
  readonly batchName?: string | null;
  readonly admissionNumber?: string | null;
  readonly studentCode: string;
  readonly courseTitle: string;
  readonly courseCode?: string | null;
  readonly paymentPlanType?: 'One-Time' | 'Installments';
  readonly feeComponentLabel: string;
  readonly paymentModeLabel: string;
  readonly transactionRef?: string | null;
  readonly bankName?: string | null;
  readonly depositDate?: string | null;
  readonly paymentStatusLabel: string;
  readonly onlineFeeInr: number;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number;
  readonly grossFeeInr: number;
  readonly discountInr: number;
  readonly netPayableInr: number;
  readonly amountPaidThisReceiptInr: number;
  readonly totalPaidToDateInr: number;
  readonly balanceDueInr: number;
  readonly gstApplicable: boolean;
  readonly gstRatePercent?: number;
  readonly remarks?: string | null;
  readonly recordedByLabel: string;
  readonly isVoided?: boolean;
  readonly voidReason?: string | null;
  readonly supersededByReceiptNumber?: string | null;
  readonly replacesReceiptNumber?: string | null;
  readonly verificationCode?: string | null;
  readonly verificationUrl?: string | null;
  readonly installmentSummary?: PdfReceiptInstallmentSummary | null;
}

/**
 * Generates and downloads an executive paperless A4 PDF for the Course Fee Invoice & Official Receipt,
 * complete with ISO/IAF/MCA/MSME institutional strip, Installment Plan & Schedule, and QR Verification.
 */
export async function exportCourseFeeInvoicePdf(
  data: CourseFeeInvoicePdfData
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // 1. Deep Navy Header Banner + Brand Tri-Accent Bar (Orange, Yellow, Green)
  doc.setFillColor(11, 31, 58); // #0B1F3A
  doc.rect(0, 0, pageWidth, 38, 'F');
  const triSegment = pageWidth / 3;
  doc.setFillColor(249, 115, 22); // #F97316 Orange
  doc.rect(0, 38, triSegment, 1.8, 'F');
  doc.setFillColor(234, 179, 8); // #EAB308 Yellow
  doc.rect(triSegment, 38, triSegment, 1.8, 'F');
  doc.setFillColor(21, 128, 61); // #15803D Green
  doc.rect(triSegment * 2, 38, pageWidth - triSegment * 2, 1.8, 'F');

  const logoDataUrl = await loadLogoPngDataUrl();
  let headerTextX = margin;
  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 5.5, 23, 23, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', margin + 1.5, 7, 20, 20);
      headerTextX = margin + 27;
    } catch {
      headerTextX = margin;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.legalName, headerTextX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(253, 186, 116); // warm orange accent
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.tagline, headerTextX, 17.2);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(7.5);
  doc.text(
    `${EMPOWER_INSTITUTE_INVOICE_META.address}  |  Phone/WhatsApp: ${EMPOWER_INSTITUTE_INVOICE_META.phoneDisplay}`,
    headerTextX,
    22.5
  );
  doc.text(
    `Academic Session: ${data.sessionLabel}  |  SAC Code: ${EMPOWER_INSTITUTE_INVOICE_META.sacCode}  |  ${EMPOWER_INSTITUTE_INVOICE_META.website}`,
    headerTextX,
    27.5
  );
  doc.setTextColor(250, 204, 21); // subtle yellow highlight for institutional credentials
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text(
    'ISO 9001:2015 Certified  •  IAF Accredited  •  MCA Registered  •  MSME (Udyam) Registered',
    headerTextX,
    33
  );

  // Header right invoice metadata
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('OFFICIAL FEE RECEIPT & INVOICE', pageWidth - margin, 11.5, {
    align: 'right',
  });
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(253, 186, 116);
  doc.text(`Receipt: ${data.receiptNumber}`, pageWidth - margin, 17.5, {
    align: 'right',
  });
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(`Invoice: ${data.invoiceNumber}`, pageWidth - margin, 22.8, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(`${formatDateTime(data.paymentDateIso)}`, pageWidth - margin, 27.8, {
    align: 'right',
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(134, 239, 172); // crisp green status tint on navy
  doc.text(`STATUS: ${data.paymentStatusLabel}`, pageWidth - margin, 33, {
    align: 'right',
  });

  let y = 44;

  // Void / Replacement banners
  if (data.isVoided) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.roundedRect(margin, y, contentWidth, 11, 1.5, 1.5, 'FD');
    doc.setTextColor(153, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(
      `VOIDED RECEIPT${data.supersededByReceiptNumber ? ` — Superseded by ${data.supersededByReceiptNumber}` : ''}`,
      margin + 3,
      y + 4.8
    );
    if (data.voidReason) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.text(`Audit Reason: ${data.voidReason}`, margin + 3, y + 9);
    }
    y += 14;
  } else if (data.replacesReceiptNumber) {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(margin, y, contentWidth, 8.5, 1.5, 1.5, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(
      `Correction Replacement Receipt for Voided Receipt ${data.replacesReceiptNumber}`,
      margin + 3,
      y + 5.5
    );
    y += 11.5;
  }

  // 2. Two-Column Details Box
  const colGap = 5;
  const colW = (contentWidth - colGap) / 2;
  const boxHeight = 46;

  // Left: Student Details
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, colW, boxHeight, 1.8, 1.8, 'FD');
  doc.setTextColor(23, 74, 133);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('BILLED TO (STUDENT DETAILS)', margin + 3.5, y + 5.8);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin + 3.5, y + 7.6, margin + colW - 3.5, y + 7.6);

  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.6);
  doc.text(data.studentName.slice(0, 36), margin + 3.5, y + 13.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `C/o Guardian: ${(data.guardianName?.trim() || 'On Record').slice(0, 34)}`,
    margin + 3.5,
    y + 18.6
  );
  doc.text(
    `Mobile: ${data.studentMobile?.trim() || 'On Record'}`,
    margin + 3.5,
    y + 23.6
  );
  doc.text(
    `Email: ${(data.studentEmail?.trim() || 'On Record').slice(0, 36)}`,
    margin + 3.5,
    y + 28.6
  );
  doc.text(
    `Batch: ${(data.batchName?.trim() || 'Assigned Academic Batch').slice(0, 36)}`,
    margin + 3.5,
    y + 33.6
  );
  const addrLines = doc.splitTextToSize(
    `Address: ${data.studentAddress?.trim() || 'Varanasi, Uttar Pradesh'}`,
    colW - 7
  ) as string[];
  doc.text(addrLines.slice(0, 2), margin + 3.5, y + 38.6);

  // Right: Receipt & Payment Particulars
  const rightX = margin + colW + colGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightX, y, colW, boxHeight, 1.8, 1.8, 'FD');
  doc.setTextColor(23, 74, 133);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('RECEIPT & PAYMENT PARTICULARS', rightX + 3.5, y + 5.8);
  doc.setDrawColor(226, 232, 240);
  doc.line(rightX + 3.5, y + 7.6, rightX + colW - 3.5, y + 7.6);

  const resolvedPlanLabel =
    data.paymentPlanType ??
    (data.installmentSummary?.isInstallmentPlan ? 'Installments' : 'One-Time');
  const courseDisplay = data.courseCode
    ? `${data.courseTitle} (${data.courseCode})`
    : data.courseTitle;

  const particularRows: [string, string][] = [
    ['Student / Enrol ID:', `${data.studentCode}${data.admissionNumber ? ` · ${data.admissionNumber}` : ''}`.slice(0, 32)],
    ['Course & Code:', courseDisplay.slice(0, 32)],
    ['Payment Plan:', resolvedPlanLabel],
    ['Payment Mode:', `${data.paymentModeLabel} (${data.feeComponentLabel})`.slice(0, 32)],
    ['UTR / Txn Ref:', (data.transactionRef || 'Institutional Desk Ledger').slice(0, 30)],
    ['Payment Status:', data.paymentStatusLabel.slice(0, 28)],
    ['SAC Code:', EMPOWER_INSTITUTE_INVOICE_META.sacCode],
  ];

  let pY = y + 12.8;
  for (const [label, val] of particularRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.text(label, rightX + 3.5, pY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(11, 31, 58);
    doc.text(val, rightX + 31, pY);
    pY += 4.8;
  }

  y += boxHeight + 5.5;

  // 3. Itemized Course & Fee Breakdown Table
  doc.setFillColor(11, 31, 58);
  doc.rect(margin, y, contentWidth, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('S.No.', margin + 3, y + 5);
  doc.text('Course & Fee Breakdown Particulars', margin + 15, y + 5);
  doc.text('SAC', margin + 124, y + 5);
  doc.text('Amount (INR)', pageWidth - margin - 3, y + 5, { align: 'right' });

  y += 7.5;

  const lineItems: { title: string; amount: string }[] = [
    {
      title: `Online Course Fee — ${data.courseTitle}${data.courseCode ? ` [${data.courseCode}]` : ''}`,
      amount: formatInrPlain(data.onlineFeeInr),
    },
  ];
  if (data.optionalClassroomOpted && data.optionalClassroomFeeInr > 0) {
    lineItems.push({
      title: 'Optional Varanasi Classroom Practical Support Fee (Separated)',
      amount: formatInrPlain(data.optionalClassroomFeeInr),
    });
  }

  doc.setDrawColor(226, 232, 240);
  lineItems.forEach((item, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 7.5, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.text(String(idx + 1), margin + 3, y + 5);
    doc.text(item.title.slice(0, 64), margin + 15, y + 5);
    doc.text(EMPOWER_INSTITUTE_INVOICE_META.sacCode, margin + 124, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(item.amount, pageWidth - margin - 3, y + 5, { align: 'right' });
    y += 7.5;
  });

  // Summary breakdown rows
  const gstRate = data.gstRatePercent ?? 18;
  const taxableBase = data.gstApplicable
    ? Math.round((data.netPayableInr / (1 + gstRate / 100)) * 100) / 100
    : data.netPayableInr;
  const totalGst = data.gstApplicable
    ? Math.round((data.netPayableInr - taxableBase) * 100) / 100
    : 0;
  const halfGst = Math.round((totalGst / 2) * 100) / 100;

  const summaryRows: { label: string; value: string; bold?: boolean; highlight?: 'emerald' | 'amber' }[] = [
    { label: 'Total Course Fee (Gross)', value: formatInrPlain(data.grossFeeInr) },
    {
      label: 'Scholarship / Promo Discount',
      value: data.discountInr > 0 ? `- ${formatInrPlain(data.discountInr)}` : formatInrPlain(0),
    },
    ...(data.gstApplicable
      ? [
          {
            label: `Taxable Value (Excl. ${gstRate}% GST)`,
            value: `Rs. ${taxableBase.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          },
          {
            label: `CGST (${gstRate / 2}%) + SGST (${gstRate / 2}%)`,
            value: `Rs. ${halfGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + Rs. ${halfGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          },
        ]
      : [
          {
            label: 'Tax / GST Status',
            value: 'Exempt — Educational Fee Receipt (SAC 999293)',
          },
        ]),
    {
      label: 'Net Payable Fee',
      value: formatInrPlain(data.netPayableInr),
      bold: true,
    },
    {
      label: `Amount Paid in This Transaction (${data.receiptNumber})`,
      value: formatInrPlain(data.amountPaidThisReceiptInr),
      bold: true,
      highlight: 'emerald',
    },
    {
      label: 'Total Paid Till Date',
      value: formatInrPlain(data.totalPaidToDateInr),
    },
    {
      label: 'Balance Due (INR)',
      value: formatInrPlain(Math.max(0, data.balanceDueInr)),
      bold: true,
      highlight: data.balanceDueInr > 0 ? 'amber' : undefined,
    },
  ];

  for (const row of summaryRows) {
    if (row.highlight === 'emerald') {
      doc.setFillColor(236, 253, 245);
    } else if (row.highlight === 'amber') {
      doc.setFillColor(255, 247, 237);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 6.8, 'FD');

    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(7.9);
    if (row.highlight === 'emerald') {
      doc.setTextColor(6, 95, 70);
    } else if (row.highlight === 'amber') {
      doc.setTextColor(154, 52, 18);
    } else {
      doc.setTextColor(30, 41, 59);
    }
    doc.text(row.label, margin + 3.5, y + 4.6);
    doc.text(row.value, pageWidth - margin - 3, y + 4.6, { align: 'right' });
    y += 6.8;
  }

  y += 4;

  // 4. Amount in Words Box
  doc.setFillColor(240, 247, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, contentWidth, 11, 1.5, 1.5, 'FD');
  doc.setTextColor(23, 74, 133);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('AMOUNT PAID IN WORDS:', margin + 3.5, y + 4.4);
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(8.2);
  doc.text(
    amountToIndianWords(data.amountPaidThisReceiptInr),
    margin + 3.5,
    y + 8.9
  );

  y += 14.5;

  // 5. Installment Plan & Schedule Section (when applicable)
  const inst = data.installmentSummary;
  if (inst && inst.isInstallmentPlan) {
    const estimatedSectionHeight = 24 + Math.min(inst.schedule.length, 6) * 6.5;
    if (y + estimatedSectionHeight > pageHeight - 46) {
      doc.addPage();
      y = 16;
    }

    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(251, 146, 60);
    doc.roundedRect(margin, y, contentWidth, 19, 1.5, 1.5, 'FD');

    doc.setTextColor(154, 52, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(
      `INSTALLMENT PLAN & SCHEDULE DETAILS (${inst.currentInstallmentLabel ?? `Total ${inst.totalInstallments} Installments`})`,
      margin + 3.5,
      y + 5
    );

    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(
      `Total Installments: ${inst.totalInstallments}  |  Due Date: ${inst.dueDate ?? 'As Scheduled'}  |  Paid Date: ${inst.paidDate ?? data.paymentDateIso.slice(0, 10)}`,
      margin + 3.5,
      y + 10.2
    );
    doc.text(
      `Paid Towards This Installment: ${formatInrPlain(inst.amountPaidTowardsInstallmentInr)}  |  Remaining in Current Installment: ${formatInrPlain(inst.remainingInCurrentInstallmentInr)}  |  Next Due: ${inst.nextDueDate ? `${inst.nextDueDate} (${formatInrPlain(inst.nextDueAmountInr)})` : 'All Settled'}`,
      margin + 3.5,
      y + 15.2
    );

    y += 21.5;

    if (inst.schedule.length > 0) {
      doc.setFillColor(23, 74, 133);
      doc.rect(margin, y, contentWidth, 6.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('Installment', margin + 3, y + 4.4);
      doc.text('Due Date', margin + 45, y + 4.4);
      doc.text('Paid Date', margin + 73, y + 4.4);
      doc.text('Scheduled', margin + 112, y + 4.4, { align: 'right' });
      doc.text('Paid', margin + 136, y + 4.4, { align: 'right' });
      doc.text('Balance', margin + 158, y + 4.4, { align: 'right' });
      doc.text('Status', pageWidth - margin - 3, y + 4.4, { align: 'right' });
      y += 6.5;

      for (const row of inst.schedule.slice(0, 10)) {
        if (y > pageHeight - 42) {
          doc.addPage();
          y = 16;
        }
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.rect(margin, y, contentWidth, 6.2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);
        doc.text(row.label, margin + 3, y + 4.2);
        doc.text(row.dueDate, margin + 45, y + 4.2);
        doc.text(row.paidDate ?? '—', margin + 73, y + 4.2);
        doc.text(formatInrPlain(row.amountInr), margin + 112, y + 4.2, { align: 'right' });
        doc.setTextColor(21, 128, 61);
        doc.text(formatInrPlain(row.paidAmountInr), margin + 136, y + 4.2, { align: 'right' });
        doc.setTextColor(row.remainingAmountInr > 0 ? 194 : 71, row.remainingAmountInr > 0 ? 65 : 85, row.remainingAmountInr > 0 ? 12 : 105);
        doc.text(formatInrPlain(row.remainingAmountInr), margin + 158, y + 4.2, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(row.status, pageWidth - margin - 3, y + 4.2, { align: 'right' });
        y += 6.2;
      }
      y += 4;
    }
  }

  if (data.bankName || data.depositDate || data.remarks) {
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const metaParts: string[] = [];
    if (data.bankName) metaParts.push(`Bank: ${data.bankName}`);
    if (data.depositDate) metaParts.push(`Deposit Date: ${data.depositDate}`);
    if (data.remarks) metaParts.push(`Remarks: ${data.remarks}`);
    const wrapped = doc.splitTextToSize(metaParts.join('  |  '), contentWidth) as string[];
    doc.text(wrapped.slice(0, 2), margin, y + 2.5);
    y += wrapped.slice(0, 2).length * 4 + 2;
  }

  // 6. Footer Terms, Scannable QR Verification & Authorized Signatory
  if (y > pageHeight - 45) {
    doc.addPage();
    y = 20;
  }
  const footerY = Math.max(y + 4, pageHeight - 44);
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  // Scannable QR Verification Block on Left
  const qrPayload =
    data.verificationUrl ||
    `${EMPOWER_INSTITUTE_INVOICE_META.verifyOriginFallback}/verify?receipt=${encodeURIComponent(data.receiptNumber)}`;
  const qrDataUrl = await generateQrCodeDataUrl(qrPayload);
  let termsStartX = margin;
  if (qrDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, footerY + 3, 24, 24, 1.2, 1.2, 'FD');
      doc.addImage(qrDataUrl, 'PNG', margin + 1.2, footerY + 4.2, 21.6, 21.6);
      doc.setFont('courier', 'bold');
      doc.setFontSize(5.8);
      doc.setTextColor(23, 74, 133);
      doc.text(
        (data.verificationCode || data.receiptNumber).slice(0, 18),
        margin + 12,
        footerY + 30.2,
        { align: 'center' }
      );
      termsStartX = margin + 28;
    } catch {
      termsStartX = margin;
    }
  }

  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('OFFICIAL VERIFICATION & FEE TERMS', termsStartX, footerY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  const terms = [
    '1. Computer-generated official fee receipt issued by Empower Educare India Pvt. Ltd.',
    '2. Online Course Fee and Optional Varanasi Classroom Lab Fee are billed separately.',
    '3. Course fees once paid are non-refundable except as governed by official institute policy; Varanasi jurisdiction.',
    `4. Verification Code: ${data.verificationCode ?? data.receiptNumber} | Recorded by: ${data.recordedByLabel}`,
  ];
  let termY = footerY + 10.2;
  for (const line of terms) {
    const wrappedTerm = doc.splitTextToSize(line, contentWidth - (termsStartX - margin) - 56) as string[];
    doc.text(wrappedTerm[0] ?? line, termsStartX, termY);
    termY += 4;
  }

  // Signatory block on right
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryOrg,
    pageWidth - margin,
    footerY + 6,
    { align: 'right' }
  );
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - margin - 50, footerY + 19, pageWidth - margin, footerY + 19);
  doc.setFontSize(8.2);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryName,
    pageWidth - margin,
    footerY + 23.5,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryTitle,
    pageWidth - margin,
    footerY + 27.5,
    { align: 'right' }
  );

  doc.save(
    `EmpowerEducare_Invoice_${sanitizeFileSlug(data.receiptNumber)}.pdf`
  );
}

export interface StructuredPdfSection {
  readonly heading: string;
  readonly lines: readonly string[];
}

export interface StructuredDocumentPdfSpec {
  readonly fileName: string;
  readonly documentType: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly metadataPairs?: readonly (readonly [string, string])[];
  readonly sections: readonly StructuredPdfSection[];
  readonly footerNote?: string;
}

/**
 * Reusable paperless PDF exporter for Course Overviews, White-Label Notes,
 * Authorized Partner Copies, Marksheets, Certificates, and Reports.
 */
export async function exportStructuredDocumentPdf(
  spec: StructuredDocumentPdfSpec
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(249, 115, 22);
  doc.rect(0, 30, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.legalName, margin, 11);

  doc.setTextColor(253, 186, 116);
  doc.setFontSize(8.2);
  doc.text(spec.documentType.toUpperCase(), margin, 17);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(
    `${EMPOWER_INSTITUTE_INVOICE_META.address}  |  WhatsApp: ${EMPOWER_INSTITUTE_INVOICE_META.phoneDisplay}`,
    margin,
    23
  );
  doc.text(
    `Generated: ${formatDateTime(new Date().toISOString())}`,
    pageWidth - margin,
    23,
    { align: 'right' }
  );

  let y = 39;

  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  const titleLines = doc.splitTextToSize(spec.title, contentWidth) as string[];
  doc.text(titleLines, margin, y);
  y += titleLines.length * 6 + 2;

  if (spec.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(spec.subtitle, contentWidth) as string[];
    doc.text(subLines, margin, y);
    y += subLines.length * 4.5 + 3;
  }

  if (spec.metadataPairs && spec.metadataPairs.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    const boxH = Math.ceil(spec.metadataPairs.length / 2) * 6.5 + 6;
    doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');

    let mY = y + 5.5;
    for (let i = 0; i < spec.metadataPairs.length; i += 2) {
      const left = spec.metadataPairs[i];
      const right = spec.metadataPairs[i + 1];
      if (left) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(71, 85, 105);
        doc.text(`${left[0]}: `, margin + 3, mY);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(11, 31, 58);
        doc.text(left[1].slice(0, 42), margin + 32, mY);
      }
      if (right) {
        const rx = margin + contentWidth / 2 + 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(71, 85, 105);
        doc.text(`${right[0]}: `, rx, mY);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(11, 31, 58);
        doc.text(right[1].slice(0, 42), rx + 29, mY);
      }
      mY += 6.5;
    }
    y += boxH + 6;
  }

  for (const section of spec.sections) {
    if (y > pageHeight - 28) {
      doc.addPage();
      y = 18;
    }
    doc.setTextColor(23, 74, 133);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(section.heading, margin, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 1.5, pageWidth - margin, y + 1.5);
    y += 6;

    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    for (const rawLine of section.lines) {
      const wrapped = doc.splitTextToSize(rawLine, contentWidth - 2) as string[];
      for (const wLine of wrapped) {
        if (y > pageHeight - 20) {
          doc.addPage();
          y = 18;
        }
        doc.text(wLine, margin + 1, y);
        y += 4.6;
      }
    }
    y += 3.5;
  }

  const footerText =
    spec.footerNote ??
    `${EMPOWER_INSTITUTE_INVOICE_META.legalName} · ${EMPOWER_INSTITUTE_INVOICE_META.address} · Paperless Digital Copy`;
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(footerText, margin, pageHeight - 10);

  const safeName = spec.fileName.endsWith('.pdf')
    ? spec.fileName
    : `${sanitizeFileSlug(spec.fileName)}.pdf`;
  doc.save(safeName);
}

/**
 * Builds the canonical public verification URL encoded inside QR codes.
 */
export function buildCertificateVerifyUrl(certificateNumber: string): string {
  const cleanCode = encodeURIComponent(certificateNumber.trim().toUpperCase());
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/verify/${cleanCode}`;
  }
  return `https://${EMPOWER_INSTITUTE_INVOICE_META.website}/verify/${cleanCode}`;
}

/**
 * Generates an ISO/IEC 18004 scannable QR code PNG Data URL 100% locally in the browser
 * (zero third-party image requests, offline-ready).
 */
export async function generateQrCodeDataUrl(text: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
      color: {
        dark: '#0B1F3A',
        light: '#FFFFFF',
      },
    });
  } catch {
    return null;
  }
}

/**
 * Generates and downloads an executive A4 Landscape Official Certificate PDF
 * with embedded scannable QR code, Empower Educare emblem, IST Issue Date, and Director Signatory.
 */
export async function exportOfficialCertificatePdf(
  cert: CertificateDetailDto
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210

  // Outer Navy & Saffron double ornamental border
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setDrawColor(11, 31, 58); // #0B1F3A
  doc.setLineWidth(2.4);
  doc.rect(9, 9, pageWidth - 18, pageHeight - 18, 'S');

  doc.setDrawColor(249, 115, 22); // #F97316
  doc.setLineWidth(0.8);
  doc.rect(12.5, 12.5, pageWidth - 25, pageHeight - 25, 'S');

  // Top Header Strip
  doc.setFillColor(11, 31, 58);
  doc.rect(14, 14, pageWidth - 28, 30, 'F');
  doc.setFillColor(249, 115, 22);
  doc.rect(14, 44, pageWidth - 28, 1.6, 'F');

  const logoDataUrl = await loadLogoPngDataUrl();
  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(20, 17, 24, 24, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', 21.5, 18.5, 21, 21);
    } catch {
      // Non-fatal fallback
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.legalName, pageWidth / 2, 26, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(253, 186, 116);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.tagline, pageWidth / 2, 33, {
    align: 'center',
  });
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(
    `${EMPOWER_INSTITUTE_INVOICE_META.address}  |  ${EMPOWER_INSTITUTE_INVOICE_META.website}`,
    pageWidth / 2,
    39.5,
    { align: 'center' }
  );

  // Institutional Accreditations Bar (ISO 9001:2015 · IAF · MCA · MSME)
  drawAuthorityBadgesStrip(doc, 24, 48.5, pageWidth - 48);

  // Revoked watermark banner if applicable
  if (cert.status === 'REVOKED') {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(220, 38, 38);
    doc.roundedRect(60, 61.5, pageWidth - 120, 9.5, 1.5, 1.5, 'FD');
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      `REVOKED CERTIFICATE — NOT VALID FOR VERIFICATION (${cert.revocationReason ?? 'Revoked by Institute'})`,
      pageWidth / 2,
      67.5,
      { align: 'center' }
    );
  }

  // Title
  doc.setTextColor(11, 31, 58);
  doc.setFont('times', 'bold');
  doc.setFontSize(25);
  doc.text('CERTIFICATE OF COMPLETION', pageWidth / 2, 77, { align: 'center' });

  doc.setDrawColor(198, 156, 71);
  doc.setLineWidth(0.75);
  doc.line(pageWidth / 2 - 46, 80.5, pageWidth / 2 + 46, 80.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text('This is to proudly certify that', pageWidth / 2, 88.5, {
    align: 'center',
  });

  // Student Name
  doc.setFont('times', 'bold');
  doc.setFontSize(23);
  doc.setTextColor(23, 74, 133);
  doc.text(cert.studentName, pageWidth / 2, 100.5, { align: 'center' });

  // Course Narrative
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `bearing Student ID ${cert.studentCode} (Enrollment ${cert.enrollmentCode}) has successfully completed all academic requirements and passed the official examination for`,
    pageWidth / 2,
    109.5,
    { align: 'center', maxWidth: 230 }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(11, 31, 58);
  doc.text(cert.courseTitle, pageWidth / 2, 122.5, { align: 'center' });

  // Performance summary band
  doc.setFillColor(252, 249, 242);
  doc.setDrawColor(198, 156, 71);
  doc.setLineWidth(0.35);
  doc.roundedRect(44, 129, pageWidth - 88, 15.5, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(11, 31, 58);
  doc.text(
    `Aggregate Score: ${cert.percentage.toFixed(2)}%    |    Grade: ${cert.grade}    |    Result: ${cert.resultLabel}    |    Status: ${cert.status}`,
    pageWidth / 2,
    138.2,
    { align: 'center' }
  );

  // Bottom Row: Left Metadata, Center QR Code, Right Founder Signature
  const bottomY = 152;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(140, 104, 35);
  doc.text('CERTIFICATE NUMBER', 24, bottomY + 4);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(11, 31, 58);
  doc.text(cert.certificateNumber, 24, bottomY + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(140, 104, 35);
  doc.text('ISSUED ON (IST)', 24, bottomY + 18.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(11, 31, 58);
  doc.text(formatDateTime(cert.issuedAt), 24, bottomY + 24);

  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Verify authenticity at /verify using Certificate No. or QR code.',
    24,
    bottomY + 31.5
  );

  // Center QR Code
  const verifyUrl = buildCertificateVerifyUrl(cert.certificateNumber);
  const qrDataUrl = await generateQrCodeDataUrl(verifyUrl);
  if (qrDataUrl) {
    try {
      doc.setDrawColor(198, 156, 71);
      doc.setLineWidth(0.4);
      doc.roundedRect(pageWidth / 2 - 16, bottomY - 1, 32, 32, 1.5, 1.5, 'S');
      doc.addImage(qrDataUrl, 'PNG', pageWidth / 2 - 14.5, bottomY + 0.5, 29, 29);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(23, 74, 133);
      doc.text('SCAN TO VERIFY', pageWidth / 2, bottomY + 35, {
        align: 'center',
      });
    } catch {
      // Non-fatal fallback
    }
  }

  // Right Signatory Block with Calligraphic Vector Signature of Ashish Verma
  drawFounderSignatureVector(doc, pageWidth - 53, bottomY + 19.5);
  doc.setDrawColor(11, 31, 58);
  doc.setLineWidth(0.35);
  doc.line(pageWidth - 82, bottomY + 21.5, pageWidth - 24, bottomY + 21.5);
  doc.setTextColor(11, 31, 58);
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryName,
    pageWidth - 53,
    bottomY + 26.5,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(23, 74, 133);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryTitle.toUpperCase(),
    pageWidth - 53,
    bottomY + 31,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.legalName,
    pageWidth - 53,
    bottomY + 35,
    { align: 'center' }
  );

  doc.save(
    `EmpowerEducare_Certificate_${sanitizeFileSlug(cert.certificateNumber)}.pdf`
  );
}

/**
 * Generates and downloads an A4 Portrait Official Statement of Marks (Marksheet) PDF
 * with stage-wise examination breakdown, minimum 33% passing criteria, QR verification code, and Director signature.
 */
export async function exportOfficialMarksheetPdf(
  cert: CertificateDetailDto
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 36, 'F');
  doc.setFillColor(249, 115, 22);
  doc.rect(0, 36, pageWidth, 1.8, 'F');

  const logoDataUrl = await loadLogoPngDataUrl();
  let textX = margin;
  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 6, 22, 22, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', margin + 1.5, 7.5, 19, 19);
      textX = margin + 26;
    } catch {
      textX = margin;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.legalName, textX, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(253, 186, 116);
  doc.text('OFFICIAL STATEMENT OF MARKS (MARKSHEET)', textX, 19.5);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(7.6);
  doc.text(
    `${EMPOWER_INSTITUTE_INVOICE_META.address}  |  ${EMPOWER_INSTITUTE_INVOICE_META.website}`,
    textX,
    25.5
  );

  let y = 46;

  // Candidate Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 36, 1.8, 1.8, 'FD');

  const pairs: [string, string][] = [
    ['Candidate Name', cert.studentName],
    ['Certificate No.', cert.certificateNumber],
    ['Student ID', cert.studentCode],
    ['Enrollment Code', cert.enrollmentCode],
    ['Course / Program', cert.courseTitle],
    ['Issue Date (IST)', formatDateTime(cert.issuedAt)],
  ];

  let mY = y + 7;
  for (let i = 0; i < pairs.length; i += 2) {
    const left = pairs[i];
    const right = pairs[i + 1];
    if (left) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(`${left[0]}:`, margin + 4, mY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(11, 31, 58);
      doc.text(left[1].slice(0, 38), margin + 34, mY);
    }
    if (right) {
      const rx = margin + contentWidth / 2 + 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(`${right[0]}:`, rx, mY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(11, 31, 58);
      doc.text(right[1].slice(0, 34), rx + 30, mY);
    }
    mY += 9.5;
  }

  y += 44;

  // Marks Table Header
  doc.setFillColor(11, 31, 58);
  doc.rect(margin, y, contentWidth, 8.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('S.No.', margin + 3, y + 5.6);
  doc.text('Assessment / Examination Stage', margin + 15, y + 5.6);
  doc.text('Type', margin + 96, y + 5.6);
  doc.text('Marks', margin + 124, y + 5.6);
  doc.text('Percent', margin + 146, y + 5.6);
  doc.text('Result', pageWidth - margin - 3, y + 5.6, { align: 'right' });
  y += 8.5;

  const stages =
    cert.stageScores.length > 0
      ? cert.stageScores
      : [
          {
            assessmentId: 'overall',
            title: `${cert.courseTitle} — Final Assessment`,
            assessmentType: 'FINAL_EXAM' as const,
            scoreObtained: Math.round(cert.percentage),
            maxScore: 100,
            percentage: cert.percentage,
            passingPercentage: 33,
            passed: true,
          },
        ];

  doc.setDrawColor(226, 232, 240);
  stages.forEach((stage, idx) => {
    doc.setFillColor(
      idx % 2 === 0 ? 255 : 248,
      idx % 2 === 0 ? 255 : 250,
      idx % 2 === 0 ? 255 : 252
    );
    doc.rect(margin, y, contentWidth, 9, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), margin + 3, y + 5.8);
    doc.text(stage.title.slice(0, 44), margin + 15, y + 5.8);
    doc.text(
      stage.assessmentType === 'FINAL_EXAM' ? 'Final Exam' : 'Module MCQ',
      margin + 96,
      y + 5.8
    );
    doc.text(`${stage.scoreObtained} / ${stage.maxScore}`, margin + 124, y + 5.8);
    doc.text(`${stage.percentage.toFixed(1)}%`, margin + 146, y + 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(stage.passed ? 6 : 185, stage.passed ? 95 : 28, stage.passed ? 70 : 28);
    doc.text(stage.passed ? 'PASS' : 'FAIL', pageWidth - margin - 3, y + 5.8, {
      align: 'right',
    });
    y += 9;
  });

  // Aggregate Footer Row
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.rect(margin, y, contentWidth, 10, 'FD');
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `OVERALL AGGREGATE: ${cert.percentage.toFixed(2)}%    |    FINAL GRADE: ${cert.grade}    |    FINAL RESULT: ${cert.resultLabel}`,
    margin + 4,
    y + 6.5
  );
  y += 18;

  // Grading Scale Note
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Grading Criteria (Master Blueprint v3.0): Grade A (>=85%) | Grade B (70-84.99%) | Grade C (55-69.99%) | Grade D (40-54.99%) | Grade E (33-39.99%). Minimum 33% required in every mandatory stage and overall aggregate.',
    margin,
    y,
    { maxWidth: contentWidth }
  );

  // Institutional Accreditations Strip on Marksheet (ISO 9001:2015 · IAF · MCA · MSME)
  drawAuthorityBadgesStrip(doc, margin, y + 12, contentWidth);

  // QR Code & Signatory Footer
  const footerY = Math.max(y + 30, 232);
  const verifyUrl = buildCertificateVerifyUrl(cert.certificateNumber);
  const qrDataUrl = await generateQrCodeDataUrl(verifyUrl);
  if (qrDataUrl) {
    try {
      doc.setDrawColor(198, 156, 71);
      doc.roundedRect(margin, footerY, 28, 28, 1.5, 1.5, 'S');
      doc.addImage(qrDataUrl, 'PNG', margin + 1.5, footerY + 1.5, 25, 25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(23, 74, 133);
      doc.text('SCAN QR TO VERIFY', margin + 14, footerY + 32, {
        align: 'center',
      });
    } catch {
      // Non-fatal fallback
    }
  }

  drawFounderSignatureVector(doc, pageWidth - margin - 28, footerY + 18);
  doc.setDrawColor(11, 31, 58);
  doc.setLineWidth(0.35);
  doc.line(pageWidth - margin - 56, footerY + 20, pageWidth - margin, footerY + 20);
  doc.setTextColor(11, 31, 58);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.8);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryName,
    pageWidth - margin - 28,
    footerY + 25,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(23, 74, 133);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryTitle.toUpperCase(),
    pageWidth - margin - 28,
    footerY + 29,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.legalName,
    pageWidth - margin - 28,
    footerY + 33,
    { align: 'center' }
  );

  doc.save(
    `EmpowerEducare_Marksheet_${sanitizeFileSlug(cert.certificateNumber)}.pdf`
  );
}

/**
 * Renders the formal institutional accreditation badge strip (ISO 9001:2015, IAF, MCA, MSME)
 * inside jsPDF documents. Strictly excludes third-party skill councils.
 */
function drawAuthorityBadgesStrip(
  doc: jsPDF,
  startX: number,
  topY: number,
  totalWidth: number
): void {
  const badges = EMPOWER_INSTITUTE_INVOICE_META.accreditations;
  const gap = 4;
  const boxW = (totalWidth - gap * (badges.length - 1)) / badges.length;
  const boxH = 10.5;

  badges.forEach((badge, idx) => {
    const bx = startX + idx * (boxW + gap);
    doc.setFillColor(252, 249, 242);
    doc.setDrawColor(198, 156, 71);
    doc.setLineWidth(0.3);
    doc.roundedRect(bx, topY, boxW, boxH, 1.2, 1.2, 'FD');

    // Small navy emblem dot
    doc.setFillColor(11, 31, 58);
    doc.circle(bx + 4.8, topY + boxH / 2, 2.8, 'F');
    doc.setDrawColor(198, 156, 71);
    doc.setLineWidth(0.25);
    doc.circle(bx + 4.8, topY + boxH / 2, 2.8, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(11, 31, 58);
    doc.text(badge.code, bx + 9.5, topY + 4.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(140, 104, 35);
    doc.text(badge.sub.toUpperCase(), bx + 9.5, topY + 8.4);
  });
}

/**
 * Renders a crisp calligraphic fountain-pen vector signature for Ashish Verma
 * centered around `centerX` sitting above `baselineY`.
 */
function drawFounderSignatureVector(
  doc: jsPDF,
  centerX: number,
  baselineY: number
): void {
  const ox = centerX - 22;
  const oy = baselineY - 12;

  doc.setDrawColor(11, 42, 91);
  doc.setLineWidth(0.55);

  // "Ashish" stylized calligraphic polyline
  const stroke1: [number, number][] = [
    [0, 10.5],
    [3.5, 2.2],
    [6.2, 1.6],
    [7.8, 10.2],
  ];
  for (let i = 0; i < stroke1.length - 1; i++) {
    doc.line(
      ox + stroke1[i]![0],
      oy + stroke1[i]![1],
      ox + stroke1[i + 1]![0],
      oy + stroke1[i + 1]![1]
    );
  }
  doc.line(ox + 2.2, oy + 7.2, ox + 10.2, oy + 6.4);

  const stroke2: [number, number][] = [
    [10.2, 6.4],
    [12.5, 8.2],
    [15.4, 2.6],
    [15.6, 9.2],
    [18.2, 6.8],
    [20.4, 8.8],
    [23.2, 6.4],
    [25.6, 8.4],
  ];
  for (let i = 0; i < stroke2.length - 1; i++) {
    doc.line(
      ox + stroke2[i]![0],
      oy + stroke2[i]![1],
      ox + stroke2[i + 1]![0],
      oy + stroke2[i + 1]![1]
    );
  }

  // "Verma" stylized calligraphic polyline
  const stroke3: [number, number][] = [
    [28.5, 3.2],
    [31.4, 10.2],
    [35.2, 2.8],
    [36.8, 7.6],
    [39.4, 6.2],
    [41.4, 8.2],
    [44.2, 6.4],
  ];
  for (let i = 0; i < stroke3.length - 1; i++) {
    doc.line(
      ox + stroke3[i]![0],
      oy + stroke3[i]![1],
      ox + stroke3[i + 1]![0],
      oy + stroke3[i + 1]![1]
    );
  }

  // Subtle signature underline flourish
  doc.setDrawColor(23, 74, 133);
  doc.setLineWidth(0.32);
  doc.line(ox + 3, oy + 11.4, ox + 43, oy + 10.8);
}

/**
 * Draws a single landscape A4 Workshop Certificate page onto a jsPDF instance.
 */
async function renderWorkshopCertificatePage(
  doc: jsPDF,
  cert: WorkshopCertificateDto,
  logoDataUrl: string | null
): Promise<void> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Ivory diploma paper background
  doc.setFillColor(255, 254, 250);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Double institutional navy & antique gold border
  doc.setDrawColor(11, 31, 58);
  doc.setLineWidth(2.6);
  doc.rect(8, 8, pageWidth - 16, pageHeight - 16);

  doc.setDrawColor(198, 156, 71);
  doc.setLineWidth(0.9);
  doc.rect(12, 12, pageWidth - 24, pageHeight - 24);

  // Header band
  doc.setFillColor(11, 31, 58);
  doc.rect(14, 14, pageWidth - 28, 30, 'F');
  doc.setFillColor(198, 156, 71);
  doc.rect(14, 44, pageWidth - 28, 1.5, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(20, 17, 24, 24, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', 21.5, 18.5, 21, 21);
    } catch {
      // Non-fatal fallback
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.legalName, pageWidth / 2, 25.5, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(230, 201, 131);
  doc.text(EMPOWER_INSTITUTE_INVOICE_META.tagline, pageWidth / 2, 32.5, {
    align: 'center',
  });
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(7.8);
  doc.text(
    `${EMPOWER_INSTITUTE_INVOICE_META.address}  |  ${EMPOWER_INSTITUTE_INVOICE_META.website}`,
    pageWidth / 2,
    39,
    { align: 'center' }
  );

  // Accreditations strip (ISO 9001:2015 · IAF · MCA · MSME)
  drawAuthorityBadgesStrip(doc, 24, 48.5, pageWidth - 48);

  if (cert.status === 'REVOKED') {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(220, 38, 38);
    doc.roundedRect(62, 61, pageWidth - 124, 9, 1.5, 1.5, 'FD');
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(
      `REVOKED WORKSHOP CERTIFICATE (${cert.revocationReason ?? 'Revoked by Institute'})`,
      pageWidth / 2,
      66.8,
      { align: 'center' }
    );
  }

  // Title
  doc.setTextColor(11, 31, 58);
  doc.setFont('times', 'bold');
  doc.setFontSize(25);
  doc.text('CERTIFICATE OF PARTICIPATION', pageWidth / 2, 76.5, {
    align: 'center',
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(140, 104, 35);
  doc.text('INSTITUTIONAL WORKSHOP & CAREER SKILL PROGRAM', pageWidth / 2, 82, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text('This is proudly presented to', pageWidth / 2, 91, {
    align: 'center',
  });

  // Participant Name
  doc.setFont('times', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(23, 74, 133);
  doc.text(cert.participantName, pageWidth / 2, 103, { align: 'center' });

  // Workshop Narrative
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'in recognition of active participation and successful completion of the workshop on',
    pageWidth / 2,
    111.5,
    { align: 'center' }
  );

  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(11, 31, 58);
  doc.text(`"${cert.workshopTitle}"`, pageWidth / 2, 120.5, {
    align: 'center',
    maxWidth: 235,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`in association with ${cert.institutionName}`, pageWidth / 2, 129, {
    align: 'center',
  });

  // Workshop Metadata Strip
  doc.setFillColor(252, 249, 242);
  doc.setDrawColor(198, 156, 71);
  doc.setLineWidth(0.35);
  doc.roundedRect(36, 134.5, pageWidth - 72, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(11, 31, 58);
  const metaSummary = `Workshop Date: ${cert.workshopDate}    |    Duration / Credits: ${cert.durationOrCredits}${cert.remarks ? `    |    Remarks: ${cert.remarks.slice(0, 48)}` : ''}`;
  doc.text(metaSummary, pageWidth / 2, 143, { align: 'center', maxWidth: pageWidth - 82 });

  // Footer Row: Left Metadata, Center QR, Right Founder Signature
  const bottomY = 154;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(140, 104, 35);
  doc.text('CERTIFICATE NO. & BATCH', 24, bottomY + 4);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(11, 31, 58);
  doc.text(cert.certificateNumber, 24, bottomY + 10);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Batch: ${cert.batchId}`, 24, bottomY + 15.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(140, 104, 35);
  doc.text('ISSUED ON (IST)', 24, bottomY + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(11, 31, 58);
  doc.text(formatDateTime(cert.issuedAt), 24, bottomY + 27);

  // Center QR
  const verifyUrl = buildCertificateVerifyUrl(cert.certificateNumber);
  const qrDataUrl = await generateQrCodeDataUrl(verifyUrl);
  if (qrDataUrl) {
    try {
      doc.setDrawColor(198, 156, 71);
      doc.roundedRect(pageWidth / 2 - 15, bottomY - 1, 30, 30, 1.5, 1.5, 'S');
      doc.addImage(qrDataUrl, 'PNG', pageWidth / 2 - 13.5, bottomY + 0.5, 27, 27);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(23, 74, 133);
      doc.text('SCAN TO VERIFY', pageWidth / 2, bottomY + 33, {
        align: 'center',
      });
    } catch {
      // Non-fatal
    }
  }

  // Right Founder Signature
  drawFounderSignatureVector(doc, pageWidth - 53, bottomY + 18.5);
  doc.setDrawColor(11, 31, 58);
  doc.setLineWidth(0.35);
  doc.line(pageWidth - 82, bottomY + 20.5, pageWidth - 24, bottomY + 20.5);
  doc.setTextColor(11, 31, 58);
  doc.setFont('times', 'bold');
  doc.setFontSize(10.2);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryName,
    pageWidth - 53,
    bottomY + 25.5,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(23, 74, 133);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.signatoryTitle.toUpperCase(),
    pageWidth - 53,
    bottomY + 30,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    EMPOWER_INSTITUTE_INVOICE_META.legalName,
    pageWidth - 53,
    bottomY + 34,
    { align: 'center' }
  );
}

/**
 * Generates and downloads a single A4 Landscape Official Workshop Certificate PDF.
 */
export async function exportWorkshopCertificatePdf(
  cert: WorkshopCertificateDto
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadLogoPngDataUrl();
  await renderWorkshopCertificatePage(doc, cert, logoDataUrl);
  doc.save(
    `EmpowerEducare_Workshop_Certificate_${sanitizeFileSlug(cert.certificateNumber)}.pdf`
  );
}

/**
 * Generates and downloads a multi-page A4 Landscape Batch PDF containing all
 * selected workshop certificates (one certificate per page).
 */
export async function exportWorkshopBatchPdf(
  certificates: readonly WorkshopCertificateDto[]
): Promise<void> {
  if (certificates.length === 0) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadLogoPngDataUrl();

  for (let i = 0; i < certificates.length; i++) {
    if (i > 0) {
      doc.addPage('a4', 'landscape');
    }
    await renderWorkshopCertificatePage(doc, certificates[i]!, logoDataUrl);
  }

  const batchSlug = sanitizeFileSlug(
    certificates[0]?.batchId || `Batch_${certificates.length}`
  );
  doc.save(`EmpowerEducare_Workshop_Batch_${batchSlug}.pdf`);
}
