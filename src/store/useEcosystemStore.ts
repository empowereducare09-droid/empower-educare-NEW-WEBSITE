import { useEffect, useState } from 'react';
import { INITIAL_NOTICES } from '../data/records';
import {
  AdmissionEnquiry,
  BookOrder,
  FeeReceipt,
  JobApplication,
  NoticeItem,
  PartnerEnquiry,
} from '../types';

const STORAGE_KEY = 'empower_educare_staging_v1';

interface StagingState {
  enquiries: AdmissionEnquiry[];
  bookOrders: BookOrder[];
  jobApplications: JobApplication[];
  partnerEnquiries: PartnerEnquiry[];
  receipts: FeeReceipt[];
  notices: NoticeItem[];
}

const DEFAULT_STATE: StagingState = {
  enquiries: [
    {
      enquiryId: 'EE-ENQ-2026-1004',
      studentName: 'Adarsh Dubey',
      fatherName: 'Manoj Kumar Dubey',
      mobile: '9839012345',
      email: 'adarsh.dubey@example.com',
      courseSlug: 'ai-powered-adfa',
      courseTitle: 'AI-Powered ADFA (Advanced Diploma in Financial Accounting)',
      learningMode: 'Hybrid',
      qualification: 'B.Com (Final Year)',
      address: 'Sigra, Varanasi, UP',
      enquirySource: 'Website Career Assessment',
      status: 'Counselor Assigned',
      createdAt: '21 Nov 2026, 11:15 AM',
    },
  ],
  bookOrders: [
    {
      orderId: 'EE-BK-2026-408',
      bookId: 'bk-01',
      bookTitle: 'TallyPrime Ultimate: Practical GST, TDS & Payroll Handbook',
      editionType: 'Printed',
      quantity: 1,
      amount: 449,
      customerName: 'Komal Singh',
      mobile: '9451023456',
      email: 'komal.singh@example.com',
      address: 'Bhelupur, Varanasi',
      paymentStatus: 'Pending Manual Confirmation',
      orderStatus: 'Processing',
      createdAt: '20 Nov 2026',
    },
  ],
  jobApplications: [],
  partnerEnquiries: [],
  receipts: [
    {
      receiptNo: 'EE-RCPT-2026-8821',
      registrationNumber: 'EE/2025/2109',
      studentName: 'Ananya Srivastava',
      courseName: 'AI-Powered ADFA (Advanced Diploma in Financial Accounting)',
      amountPaid: 2500,
      paymentMethod: 'Razorpay UPI / Card',
      transactionRef: 'pay_RZP2026EE8821',
      reconciliationStatus: 'Reconciled in EDU-OS',
      paidAt: '12 Oct 2026, 04:22 PM',
    },
  ],
  notices: INITIAL_NOTICES,
};

function loadState(): StagingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<StagingState>;
    return {
      enquiries: parsed.enquiries ?? DEFAULT_STATE.enquiries,
      bookOrders: parsed.bookOrders ?? DEFAULT_STATE.bookOrders,
      jobApplications: parsed.jobApplications ?? DEFAULT_STATE.jobApplications,
      partnerEnquiries: parsed.partnerEnquiries ?? DEFAULT_STATE.partnerEnquiries,
      receipts: parsed.receipts ?? DEFAULT_STATE.receipts,
      notices: parsed.notices && parsed.notices.length > 0 ? parsed.notices : DEFAULT_STATE.notices,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useEcosystemStore() {
  const [state, setState] = useState<StagingState>(loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [state]);

  const addEnquiry = (
    payload: Omit<AdmissionEnquiry, 'enquiryId' | 'status' | 'createdAt'>
  ): AdmissionEnquiry => {
    const num = 1005 + state.enquiries.length;
    const record: AdmissionEnquiry = {
      ...payload,
      enquiryId: `EE-ENQ-2026-${num}`,
      status: 'New Lead',
      createdAt: new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setState((prev) => ({ ...prev, enquiries: [record, ...prev.enquiries] }));
    return record;
  };

  const addBookOrder = (
    payload: Omit<BookOrder, 'orderId' | 'paymentStatus' | 'orderStatus' | 'createdAt'>
  ): BookOrder => {
    const num = 409 + state.bookOrders.length;
    const record: BookOrder = {
      ...payload,
      orderId: `EE-BK-2026-${num}`,
      paymentStatus: 'Pending Manual Confirmation',
      orderStatus: 'Order Received',
      createdAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    setState((prev) => ({ ...prev, bookOrders: [record, ...prev.bookOrders] }));
    return record;
  };

  const addJobApplication = (
    payload: Omit<JobApplication, 'applicationId' | 'status' | 'appliedAt'>
  ): JobApplication => {
    const num = 701 + state.jobApplications.length;
    const record: JobApplication = {
      ...payload,
      applicationId: `EE-JOB-2026-${num}`,
      status: 'Submitted',
      appliedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    setState((prev) => ({ ...prev, jobApplications: [record, ...prev.jobApplications] }));
    return record;
  };

  const addPartnerEnquiry = (
    payload: Omit<PartnerEnquiry, 'id' | 'createdAt'>
  ): PartnerEnquiry => {
    const num = 201 + state.partnerEnquiries.length;
    const record: PartnerEnquiry = {
      ...payload,
      id: `EE-PTR-REQ-${num}`,
      createdAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    setState((prev) => ({ ...prev, partnerEnquiries: [record, ...prev.partnerEnquiries] }));
    return record;
  };

  const addFeeReceipt = (
    payload: Omit<FeeReceipt, 'receiptNo' | 'transactionRef' | 'reconciliationStatus' | 'paidAt'>
  ): FeeReceipt => {
    const num = 8822 + state.receipts.length;
    const record: FeeReceipt = {
      ...payload,
      receiptNo: `EE-RCPT-2026-${num}`,
      transactionRef: `pay_RZP2026EE${num}`,
      reconciliationStatus: 'Recorded — Pending EDU-OS Ledger Sync',
      paidAt: new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setState((prev) => ({ ...prev, receipts: [record, ...prev.receipts] }));
    return record;
  };

  const publishNotice = (payload: Omit<NoticeItem, 'id' | 'date'>): NoticeItem => {
    const record: NoticeItem = {
      ...payload,
      id: `nt-${Date.now()}`,
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    setState((prev) => ({ ...prev, notices: [record, ...prev.notices] }));
    return record;
  };

  return {
    ...state,
    addEnquiry,
    addBookOrder,
    addJobApplication,
    addPartnerEnquiry,
    addFeeReceipt,
    publishNotice,
  };
}
