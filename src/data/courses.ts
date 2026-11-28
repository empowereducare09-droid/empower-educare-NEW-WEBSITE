import { Course } from '../types';

export const COURSES_MASTER: Course[] = [
  {
    id: 'crs-adfa',
    slug: 'ai-powered-adfa',
    code: 'ADFA',
    title: 'AI-Powered ADFA (Advanced Diploma in Financial Accounting)',
    tagline: 'Flagship 12-month career diploma combining GST, Income Tax, TallyPrime, Excel Analytics & AI Accounting Workflows.',
    category: 'Accounting',
    level: 'Advanced',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 12,
    durationLabel: '12 Months',
    onlineFee: 6999,
    classroomMonthlyMin: 1200,
    classroomMonthlyMax: 1500,
    onlineAccessDuration: '18 Months Recorded + Live Q&A Access',
    offlineAccessNote: 'Optional Varanasi campus lab & classroom sessions billed separately at ₹1,200 – ₹1,500/month.',
    aiPowered: true,
    aiIntegrationDetail: 'Includes guided AI prompt workflows for ledger reconciliation, GST circular summaries, Excel formula generation, and automated audit checklists (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'Our flagship diploma built on Varanasi accounting pedagogy since 2003. Designed to transform commerce and non-commerce graduates into office-ready senior accounts executives capable of handling complete books of accounts, statutory returns, and AI-assisted MIS reporting.',
    learningOutcomes: [
      'Maintain full-cycle computerized accounts for trading, service, and manufacturing firms in TallyPrime.',
      'Prepare and file GSTR-1, GSTR-3B, GSTR-2B reconciliation, TDS returns, and Payroll compliances.',
      'Build automated financial MIS dashboards and cash-flow models using Excel Expert & AI tools.',
      'Audit trial balances, finalize Balance Sheets, and handle CA office or corporate accounts independently.'
    ],
    highlights: [
      '100% Practical Voucher & Real-Invoice Case Studies',
      'White-Labeled Empower Educare PDF Notes & PPT Decks',
      'AI-Assisted Accounting & Tax Research Modules',
      'Dedicated Placement Cell & Interview Preparation'
    ],
    whoShouldJoin: [
      'B.Com, M.Com, BBA, MBA students aiming for core accounting jobs',
      '12th pass learners seeking a structured 1-year vocational career diploma',
      'Working billing operators upgrading to GST, TDS & Finalization roles',
      'Small business owners managing in-house business accounts'
    ],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Computer Fundamentals, MS Office & AI Productivity',
        topics: ['Windows & Cloud File Systems', 'Business Documentation in MS Word', 'Executive Presentations in PowerPoint', 'AI Prompting for Daily Office Communication'],
        practicalLab: 'Draft 10 corporate templates, audit memos, and boardroom decks.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Financial Accounting Principles & Manual to Digital Books',
        topics: ['Golden Rules & Double Entry System', 'Journal, Ledger, Cash Book & Bank Reconciliation', 'Depreciation, Provisions & Adjustments', 'Final Accounts: Trading, P&L and Balance Sheet'],
        practicalLab: 'Close end-to-end books of a Varanasi textile trading enterprise.'
      },
      {
        moduleNumber: 'Module 03',
        title: 'TallyPrime Ultimate with GST, E-Way Bill & E-Invoicing',
        topics: ['Company Creation, Inventory, Batch & Godown Control', 'CGST, SGST, IGST, RCM & Composition Scheme', 'GSTR-1, GSTR-3B & GSTR-2B Reconciliation in TallyPrime', 'TDS, TCS, Payroll Processing & Banking Utility'],
        practicalLab: 'Enter 150+ real business invoices and generate error-free JSON return files.'
      },
      {
        moduleNumber: 'Module 04',
        title: 'Advanced Excel, Financial MIS & AI Accounting Workflows',
        topics: ['XLOOKUP, INDEX-MATCH, Dynamic Arrays & Pivot Dashboards', 'Aging Receivables & Cash Flow Forecasting', 'Using AI Tools for Invoice Extraction & Query Drafting (Free till Daily Limits)'],
        practicalLab: 'Build a live automated GST reconciliation workbook and CFO monthly dashboard.'
      }
    ],
    practicalTraining: [
      '120+ hours of guided lab simulations on TallyPrime & Excel',
      'Real-world GST portal mock filing & invoice matching practice',
      'Weekly practical voucher entry speed & accuracy benchmarks'
    ],
    projectsAndAssignments: [
      'Capstone Project 1: Complete Annual Books & GST Return for a Multi-State Distributor',
      'Capstone Project 2: Automated Payroll & TDS Compliance Register in TallyPrime + Excel',
      'Capstone Project 3: AI-Assisted Financial Ratio & P&L Variance Presentation'
    ],
    learningMaterials: [
      'Empower Educare White-Label Printed / Digital Study Manuals (Ashish Verma Series)',
      'Downloadable Chapter-Wise Branded PDF Notes & Lecture PPTs',
      '200+ Practice Vouchers, Sample GST Invoices & Excel Templates'
    ],
    certificateAndAssessment: 'Continuous practical evaluation + Final Proctored Online/Campus Exam. Graduates receive a QR-verifiable Empower Educare Diploma Certificate registered in EDU-OS.',
    careerOpportunities: [
      'Senior Accounts Executive',
      'GST & Tax Compliance Assistant',
      'TallyPrime Billing & Inventory Manager',
      'MIS & Finance Operations Analyst',
      'Freelance Bookkeeping Consultant'
    ],
    faqs: [
      {
        question: 'Is classroom fee included in the online course fee?',
        answer: 'No. Online course fee (₹6,999) covers full digital curriculum, recorded classes, PDF/PPT notes, tests, and certification. Classroom/Lab sessions at our Varanasi campus are completely optional and billed separately at ₹1,200–₹1,500/month.'
      },
      {
        question: 'Can a non-commerce student join ADFA?',
        answer: 'Yes. Module 02 starts from absolute accounting fundamentals so Arts and Science graduates master debit/credit concepts comfortably.'
      },
      {
        question: 'How does AI Integration work inside the course?',
        answer: 'Students learn practical AI workflows for Excel formulas, GST notice interpretation, and financial report drafting using included daily AI practice limits (Free till Consumed Daily Limits).'
      }
    ],
    whiteLabelPdfTitle: 'ADFA Module 03 — GST Reconciliation & TallyPrime Practical Workbook',
    whiteLabelPptTitle: 'ADFA Lecture Deck — GSTR-2B Matching & AI Audit Workflows',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'AI-Powered ADFA: Statutory GST Accounting Architecture',
        subtitle: 'Module 03 · Lesson 04 · Practical Ledger & Return Flow',
        bulletPoints: [
          'Structured voucher entry ensures clean GSTR-1 and GSTR-3B auto-population.',
          'Segregate Intra-State (CGST/SGST) vs Inter-State (IGST) ledgers with proper HSN codes.',
          'Validate supplier GSTIN format before finalizing purchase vouchers.'
        ],
        practicalExample: 'Varanasi Trading Co. purchases ₹2,50,000 inventory @ 18% IGST from Surat → Input IGST ₹45,000 booked under Duties & Taxes.',
        keyTakeaway: 'Clean voucher classification eliminates 90% of month-end GST return mismatches.'
      },
      {
        slideNumber: 2,
        title: 'GSTR-2B Reconciliation Using TallyPrime & Excel',
        subtitle: 'Module 03 · Lesson 05 · Input Tax Credit Protection',
        bulletPoints: [
          'Download monthly GSTR-2B JSON directly from the GST portal.',
          'Import JSON into TallyPrime GSTR-2B Reconciliation report to auto-match supplier invoices.',
          'Flag Missing-in-2B and Value-Mismatch invoices for vendor follow-up before ITC claim.'
        ],
        practicalExample: 'Invoice #INV-409 shows ₹18,000 IGST in Books vs ₹16,200 in GSTR-2B → Hold ₹1,800 differential ITC until vendor amends GSTR-1.',
        keyTakeaway: 'Never claim unverified Input Tax Credit; reconcile 2B before the 20th of every month.'
      },
      {
        slideNumber: 3,
        title: 'AI-Assisted Error Diagnostics & Audit Readiness',
        subtitle: 'Module 04 · AI Productivity Integration (Free till Daily Limits)',
        bulletPoints: [
          'Draft polite GST mismatch follow-up emails to suppliers in seconds using structured prompts.',
          'Generate dynamic Excel XLOOKUP & SUMIFS formulas to compare multi-branch trial balances.',
          'Review HSN rate notifications and summarize compliance checklists accurately.'
        ],
        practicalExample: 'Prompt: "Create an Excel formula to flag invoice numbers present in Purchase_Register but absent in GSTR_2B sheet."',
        keyTakeaway: 'AI accelerates routine drafting and formula checks while accountant judgment remains final.'
      }
    ],
    seoTitle: 'AI-Powered ADFA Course in Varanasi & Online | Empower Educare',
    seoDescription: 'Enroll in Empower Educare’s 12-month AI-Powered ADFA Diploma covering TallyPrime, GST, TDS, Advanced Excel & Practical Accounting. Online & Classroom modes.'
  },
  {
    id: 'crs-cae',
    slug: 'cae-certified-accounting-executive',
    code: 'CAE',
    title: 'CAE (Certified Accounting Executive)',
    tagline: 'Focused 6-month fast-track accounting certification for immediate corporate accounts & taxation roles.',
    category: 'Accounting',
    level: 'Intermediate',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 6,
    durationLabel: '6 Months',
    onlineFee: 4499,
    classroomMonthlyMin: 1100,
    classroomMonthlyMax: 1500,
    onlineAccessDuration: '12 Months Digital LMS Access',
    offlineAccessNote: 'Optional Varanasi classroom support available separately at ₹1,100 – ₹1,500/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI-assisted financial statement review, ledger categorization, and email drafting workflows (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'CAE is built for graduates and working learners who want complete command over TallyPrime, GST filing, TDS, and business Excel in 6 intensive months without filler theory.',
    learningOutcomes: [
      'Execute day-to-day billing, inventory tracking, and banking entries in TallyPrime.',
      'Compute and reconcile monthly GST liabilities and TDS deductions accurately.',
      'Generate management-ready Profit & Loss, Receivables, and Payables reports.'
    ],
    highlights: [
      'Job-Focused 6-Month Fast-Track Curriculum',
      'Real Commercial Voucher Sets & Tax Forms',
      'Branded Empower Educare PDF & PPT Study Pack',
      'Placement Assistance & Resume Review'
    ],
    whoShouldJoin: [
      'Final-year B.Com / M.Com students preparing for campus or local placements',
      'Job seekers needing a job-ready accounting credential in 6 months',
      'Data entry staff transitioning to full accounting executive roles'
    ],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Core Financial Accounting & Voucher Logic',
        topics: ['Accounting Cycle & Trial Balance', 'BRS & Cash Flow Controls', 'Adjustments & Closing Stock Valuation'],
        practicalLab: 'Manual-to-Tally migration of a 3-month retail business.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'TallyPrime Accounting, Inventory & GST',
        topics: ['GST Sales/Purchase & Credit/Debit Notes', 'E-Way Bill & E-Invoice Structure', 'GSTR-1 & 3B Preparation'],
        practicalLab: 'Complete GST cycle for a wholesale electronics firm.'
      },
      {
        moduleNumber: 'Module 03',
        title: 'TDS, Payroll & Business Excel with AI',
        topics: ['TDS Sections 194C, 194J, 194I & Challan 281', 'Salary Sheet, PF & ESIC Basics', 'Excel Pivot Tables & AI Formula Drafting'],
        practicalLab: 'Monthly TDS & Salary compliance register submission.'
      }
    ],
    practicalTraining: ['75+ practical lab assignments', 'Live mock GST & TDS return walkthroughs'],
    projectsAndAssignments: ['End-to-End 6-Month Trading Account Finalization Project', 'TDS Quarterly Compliance Workbook'],
    learningMaterials: ['Empower Educare White-Label PDF Handbooks', 'Structured Classroom PPT Decks', 'TallyPrime Backup Practice Files'],
    certificateAndAssessment: 'Practical Assessment + Online MCQ & Case Exam. Verified Certificate issued via Empower Educare Verification Engine.',
    careerOpportunities: ['Accounts Executive', 'GST Billing Coordinator', 'Junior Accountant at CA Firms', 'Back-Office Finance Associate'],
    faqs: [
      {
        question: 'How is CAE different from ADFA?',
        answer: 'CAE is a 6-month focused accounting & taxation program, whereas ADFA is a comprehensive 12-month diploma covering full office computing, advanced Excel dashboards, deeper audit case studies, and career modules.'
      }
    ],
    whiteLabelPdfTitle: 'CAE Handbook — Practical Voucher, TDS & BRS Guide',
    whiteLabelPptTitle: 'CAE Lecture Deck — TDS Sections & Monthly Compliance Cycle',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'CAE Practical Framework: TDS Compliance Essentials',
        subtitle: 'Module 03 · Direct Tax Operations',
        bulletPoints: [
          'Identify applicable section thresholds: 194C (Contractors), 194J (Professional Fees), 194I (Rent).',
          'Deduct TDS at the time of credit or payment, whichever is earlier.',
          'Deposit Challan 281 by the 7th of the following month to avoid interest penalties.'
        ],
        practicalExample: 'Professional CA fee bill of ₹50,000 booked → Deduct 10% TDS (₹5,000) u/s 194J; Net payable ₹45,000.',
        keyTakeaway: 'Timely deduction and challan deposit protect businesses from disallowance u/s 40(a)(ia).'
      },
      {
        slideNumber: 2,
        title: 'Bank Reconciliation Statement (BRS) in TallyPrime',
        subtitle: 'Module 01 · Cash & Bank Integrity',
        bulletPoints: [
          'Import bank statement Excel/CSV directly into TallyPrime Auto-BRS.',
          'Isolate cheques issued but not presented and bank charges unrecorded in books.',
          'Reconcile closing bank balance weekly for accurate working-capital visibility.'
        ],
        practicalExample: 'Cheque #88210 for ₹24,500 issued on 29th March cleared on 2nd April → Recorded as timing difference in March BRS.',
        keyTakeaway: 'Zero-error BRS is the first checkpoint of every statutory audit.'
      }
    ],
    seoTitle: 'CAE Certified Accounting Executive Course | Empower Educare',
    seoDescription: 'Fast-track 6-month Certified Accounting Executive (CAE) course with TallyPrime, GST, TDS, and AI-powered Excel workflows at Empower Educare.'
  },
  {
    id: 'crs-tally-ultimate',
    slug: 'tallyprime-ultimate',
    code: 'TP-ULT',
    title: 'TallyPrime Ultimate (GST, TDS, Payroll & AI)',
    tagline: 'Master every feature of TallyPrime from inventory & manufacturing to GST reconciliation, TDS & payroll.',
    category: 'Accounting',
    level: 'Advanced',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 4,
    durationLabel: '4 Months',
    onlineFee: 2999,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1400,
    onlineAccessDuration: '12 Months Online Access',
    offlineAccessNote: 'Optional Varanasi classroom/lab practice billed separately at ₹1,000 – ₹1,400/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI error troubleshooting assistant templates for TallyPrime exceptions, GST mismatch alerts, and MIS narration summaries (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'Authored directly around Empower Educare’s bestselling TallyPrime curriculum. Covers basic-to-expert TallyPrime including multi-godown inventory, Bill of Materials (BOM), complete GST returns, E-Invoicing, TDS, TCS, Payroll, and Data Security.',
    learningOutcomes: [
      'Configure GST, E-Way Bill, E-Invoicing, and multi-rate tax ledgers in TallyPrime.',
      'Manage complex manufacturing BOM, batch expiry, and cost-center accounting.',
      'Resolve GSTR-1/2B/3B uncertain transactions and generate audit-ready reports.'
    ],
    highlights: [
      'Based on Ashish Verma’s Published TallyPrime Book',
      'Latest TallyPrime Release & GST 2B Reconciliation',
      'Manufacturing, Trading & Service Case Datasets',
      'White-Label Empower Educare PDF & PPT Guides'
    ],
    whoShouldJoin: ['Commerce students & graduates', 'Accountants upgrading from Tally.ERP 9 to TallyPrime', 'Business owners & CA interns'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Accounting & Inventory Architecture',
        topics: ['Chart of Accounts & Voucher Types', 'Stock Groups, Godowns, Batch & Expiry', 'Order Processing & Bill of Materials (BOM)'],
        practicalLab: 'Setup manufacturing company with raw material consumption journal.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Complete GST, E-Way Bill & E-Invoicing',
        topics: ['Regular & Composition GST Configuration', 'Reverse Charge, Exports & Credit Notes', 'GSTR-1, 3B & 2B Auto Reconciliation'],
        practicalLab: 'Resolve 25 intentional GST exception entries in TallyPrime.'
      },
      {
        moduleNumber: 'Module 03',
        title: 'TDS, TCS, Payroll & Security Controls',
        topics: ['TDS Nature of Payment & Form 26Q', 'Employee Pay Heads, Attendance & Payslips', 'User Roles, TallyVault & Auto Backup'],
        practicalLab: 'Generate complete monthly salary register and payslip PDFs.'
      }
    ],
    practicalTraining: ['60+ structured TallyPrime practical exercises', 'Exception resolution drills'],
    projectsAndAssignments: ['Complete Manufacturing & GST Case Company File'],
    learningMaterials: ['TallyPrime Shortcut Cheatsheet PDF', 'Branded Lecture PPT Slides', 'Practice Company Backup Data'],
    certificateAndAssessment: 'Practical TallyPrime Test + Verified Digital & Printed Certificate.',
    careerOpportunities: ['TallyPrime Specialist', 'GST Accountant', 'Inventory & Billing Executive'],
    faqs: [
      {
        question: 'Does this cover the latest TallyPrime interface and GSTR-2B matching?',
        answer: 'Yes, the entire syllabus is updated for the latest TallyPrime release including Edit Log, E-Invoicing, and automated GSTR-2B reconciliation.'
      }
    ],
    whiteLabelPdfTitle: 'TallyPrime Ultimate — Master Shortcut & GST Exception Guide',
    whiteLabelPptTitle: 'TallyPrime Ultimate — BOM Manufacturing & Cost Centers Deck',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'TallyPrime Ultimate: Resolving Uncertain GST Transactions',
        subtitle: 'Module 02 · Zero-Error Return Readiness',
        bulletPoints: [
          'Always check "Uncertain Transactions (Corrections Needed)" count before exporting GSTR-1.',
          'Common causes: Missing HSN/SAC, mismatch in state vs tax type, or invalid GSTIN.',
          'Use Alt+G (Go To) to jump directly between GSTR-1 and source vouchers.'
        ],
        practicalExample: 'Inter-state party billed with CGST+SGST triggers mismatch → Correct tax ledger to IGST to clear exception.',
        keyTakeaway: 'Zero uncertain transactions guarantees clean JSON upload on the GST portal.'
      }
    ],
    seoTitle: 'TallyPrime Ultimate Course (GST, TDS, Payroll) | Empower Educare',
    seoDescription: 'Master TallyPrime with GST, GSTR-2B reconciliation, TDS, Payroll, BOM & AI workflows. Online & Varanasi Classroom options at Empower Educare.'
  },
  {
    id: 'crs-tally-basic-pro',
    slug: 'tallyprime-basic-pro',
    code: 'TP-PRO',
    title: 'TallyPrime Basic Pro',
    tagline: 'Practical foundation in computerized billing, vouchers, inventory & everyday GST entries.',
    category: 'Accounting',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 2,
    durationLabel: '2 Months',
    onlineFee: 1499,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '6 Months Online Access',
    offlineAccessNote: 'Optional Varanasi classroom lab billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI voucher-entry tutor prompts and accounting terminology explanations (Free till Consumed Daily Limits).',
    featured: false,
    introduction: 'Ideal starting course for beginners, shopkeepers, and billing executives who want solid practical fluency in TallyPrime voucher entry, GST invoicing, and day-to-day reporting.',
    learningOutcomes: [
      'Create companies, ledgers, stock items, and record all standard business vouchers.',
      'Generate GST-compliant tax invoices and track party-wise outstanding bills.',
      'Read Day Book, Cash/Bank Book, Trial Balance, and Profit & Loss statements.'
    ],
    highlights: ['Zero Prior Accounting Experience Needed', 'Step-by-Step Hindi + English Clear Instruction', 'White-Label Empower Educare PDF Workbook'],
    whoShouldJoin: ['Beginners & 10th/12th students', 'Retail billing operators', 'Shop & MSME owners'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Company Setup & Core Vouchers',
        topics: ['Company Creation & Features', 'Contra, Payment, Receipt, Journal, Sales & Purchase', 'Bill-Wise Party Details'],
        practicalLab: 'Record 50 retail store daily transactions.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Inventory & Basic GST Billing',
        topics: ['Stock Units, HSN & Tax Rates', 'Printing Professional GST Invoices', 'Outstanding Receivables & Reports'],
        practicalLab: 'Generate 20 GST invoices with discounts and round-off.'
      }
    ],
    practicalTraining: ['30+ guided billing & ledger entry labs'],
    projectsAndAssignments: ['Retail Store 1-Month Live Voucher Project'],
    learningMaterials: ['Empower Educare Branded PDF Workbook', 'Quick-Reference Shortcut PPT'],
    certificateAndAssessment: 'Online Practical Assessment + Verified Certificate.',
    careerOpportunities: ['Billing Executive', 'Junior Tally Operator', 'Store Accounts Assistant'],
    faqs: [
      {
        question: 'Can I upgrade from TallyPrime Basic Pro to TallyPrime Ultimate later?',
        answer: 'Yes, students can seamlessly upgrade to TallyPrime Ultimate or ADFA by paying only the balance course difference.'
      }
    ],
    whiteLabelPdfTitle: 'TallyPrime Basic Pro — Daily Billing & Voucher Guide',
    whiteLabelPptTitle: 'TallyPrime Basic Pro — Voucher Keys & Invoice Setup',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'Essential TallyPrime Voucher Shortcuts',
        subtitle: 'Module 01 · Fast Keyboard Accounting',
        bulletPoints: [
          'F4 Contra (Cash-Bank transfers), F5 Payment, F6 Receipt, F7 Journal.',
          'F8 Sales Invoice & F9 Purchase Invoice with automatic GST calculation.',
          'Alt+P to preview and print professional GST-compliant invoices.'
        ],
        practicalExample: 'Cash deposited into SBI Current Account ₹15,000 → Press F4 (Contra), Credit Cash, Debit SBI Bank.',
        keyTakeaway: 'Keyboard fluency doubles daily voucher processing speed.'
      }
    ],
    seoTitle: 'TallyPrime Basic Pro Course for Beginners | Empower Educare',
    seoDescription: 'Learn TallyPrime from scratch: voucher entry, inventory, GST billing, and business reports in 2 months with Empower Educare.'
  },
  {
    id: 'crs-excel-expert',
    slug: 'excel-expert',
    code: 'EXCEL',
    title: 'Excel Expert (Formulas, Dashboards & AI)',
    tagline: 'From clean spreadsheets to XLOOKUP, Pivot Dashboards, Power Query & AI formula automation.',
    category: 'Office & Excel',
    level: 'Intermediate',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 2,
    durationLabel: '2 Months',
    onlineFee: 1999,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1300,
    onlineAccessDuration: '9 Months Online Access',
    offlineAccessNote: 'Optional Varanasi campus lab billed separately at ₹1,000 – ₹1,300/month.',
    aiPowered: true,
    aiIntegrationDetail: 'Prompt-driven complex formula builder, VBA macro drafting, and automated data-cleaning workflows using AI (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'Every modern office role—accounting, HR, sales, logistics, or analytics—demands real Excel mastery. This course turns learners into spreadsheet problem-solvers who build interactive dashboards and automate repetitive tasks.',
    learningOutcomes: [
      'Master 80+ high-impact formulas: XLOOKUP, SUMIFS, INDEX-MATCH, IFERROR, TEXTSPLIT.',
      'Transform raw multi-thousand-row CSV exports into clean Pivot Table & Slicer dashboards.',
      'Automate monthly data merging using Power Query and AI-assisted formula generation.'
    ],
    highlights: ['50+ Downloadable Real Business Datasets', 'MIS & Financial Dashboard Templates', 'AI Formula & Data Cleaning Integration'],
    whoShouldJoin: ['Accountants & Finance Analysts', 'MIS Executives & Office Coordinators', 'College students preparing for corporate interviews'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Core Productivity & Logical/Lookup Mastery',
        topics: ['Data Validation & Conditional Formatting', 'Nested IF, IFS, SUMIFS, COUNTIFS', 'VLOOKUP, XLOOKUP & INDEX-MATCH'],
        practicalLab: 'Build an automated GST invoice lookup & commission calculator.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Pivot Dashboards, Power Query & AI Automation',
        topics: ['Pivot Tables, Calculated Fields & Interactive Slicers', 'Power Query Unpivot & Folder Combine', 'AI Prompts for Complex Formulas & Data Insights'],
        practicalLab: 'Create an interactive 12-month branch sales & receivables dashboard.'
      }
    ],
    practicalTraining: ['40+ real-world spreadsheet problem labs', 'Timed Excel interview test simulations'],
    projectsAndAssignments: ['Executive Sales & Receivables Dashboard', 'Automated Attendance & Overtime Tracker'],
    learningMaterials: ['Empower Educare Excel Formula Compendium PDF', 'Branded Dashboard Design PPT', 'Practice .xlsx Files'],
    certificateAndAssessment: 'Practical Workbook Submission + Verified Certificate.',
    careerOpportunities: ['MIS Executive', 'Data Reporting Analyst', 'Accounts & Operations Coordinator'],
    faqs: [
      {
        question: 'Which Excel version is taught?',
        answer: 'We teach modern Excel (2019/2021/365) while always explaining backward-compatible alternatives for older office systems.'
      }
    ],
    whiteLabelPdfTitle: 'Excel Expert — 80 Must-Know Corporate Formulas PDF',
    whiteLabelPptTitle: 'Excel Expert — Designing Zero-Clutter MIS Dashboards',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'Why XLOOKUP Replaces VLOOKUP in Modern Finance',
        subtitle: 'Module 01 · Dynamic Lookup Functions',
        bulletPoints: [
          'Searches both left and right columns without column-index counting errors.',
          'Built-in if_not_found argument removes ugly #N/A errors cleanly.',
          'Defaults to exact match—preventing accidental wrong-rate billing.'
        ],
        practicalExample: '=XLOOKUP(A2, RateMaster!B:B, RateMaster!D:D, "Check SKU")',
        keyTakeaway: 'Clean lookup architecture makes financial sheets auditable and break-proof.'
      }
    ],
    seoTitle: 'Excel Expert Course with Dashboards & AI | Empower Educare',
    seoDescription: 'Master Excel formulas, XLOOKUP, Pivot Dashboards, Power Query, and AI automation in 2 months. Online & Classroom training at Empower Educare.'
  },
  {
    id: 'crs-office-expert',
    slug: 'office-expert',
    code: 'OFFICE',
    title: 'Office Expert (MS Office + AI Productivity)',
    tagline: 'Complete workplace command over MS Word, Excel, PowerPoint, Google Workspace & AI Office Tools.',
    category: 'Office & Excel',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 3,
    durationLabel: '3 Months',
    onlineFee: 2199,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '9 Months Online Access',
    offlineAccessNote: 'Optional Varanasi classroom sessions billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI-assisted letter drafting, presentation outlining, spreadsheet formulas, and professional email polishing (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'Designed to make students, teachers, and office staff genuinely fast and self-reliant across MS Word, Excel, PowerPoint, email etiquette, cloud drives, and modern AI writing/productivity tools.',
    learningOutcomes: [
      'Format professional reports, mail-merge letters, and bilingual documents in MS Word.',
      'Manage office trackers, budgets, and formulas confidently in MS Excel.',
      'Design clear business presentations in PowerPoint and collaborate via Google Workspace.'
    ],
    highlights: ['Practical Office Task Simulations', 'Google Docs/Sheets/Forms Included', 'AI Writing & Slide Structuring Workflows'],
    whoShouldJoin: ['Students & fresh graduates', 'Back-office & administrative staff', 'School/college educators & entrepreneurs'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'MS Word & Professional Documentation',
        topics: ['Styles, Tables, Page Layouts & Mail Merge', 'Official Letters, Resumes & Reports', 'PDF Conversion & Printing Controls'],
        practicalLab: 'Generate 50 personalized offer letters using Mail Merge.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'MS Excel, PowerPoint & Cloud AI Tools',
        topics: ['Essential Formulas, Charts & Print Setup', 'Clean Corporate Slide Decks & Transitions', 'Google Drive, Forms & AI Drafting Workflows'],
        practicalLab: 'Build a complete department monthly review presentation.'
      }
    ],
    practicalTraining: ['45+ daily office workflow assignments'],
    projectsAndAssignments: ['Complete Office Admin Portfolio (Report + Budget Sheet + Deck)'],
    learningMaterials: ['Empower Educare Office Productivity PDF', 'Branded PPT Templates'],
    certificateAndAssessment: 'Practical Project Evaluation + Verified Certificate.',
    careerOpportunities: ['Office Executive', 'Administrative Coordinator', 'Front-Desk & Back-Office Operator'],
    faqs: [
      {
        question: 'Is Hindi/English typing guidance included?',
        answer: 'Yes, keyboard layout practice and speed tips are provided alongside document formatting.'
      }
    ],
    whiteLabelPdfTitle: 'Office Expert — Corporate Document & Mail Merge Manual',
    whiteLabelPptTitle: 'Office Expert — High-Impact Presentation Design Rules',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'Mail Merge Workflow for Bulk Official Letters',
        subtitle: 'Module 01 · Office Automation',
        bulletPoints: [
          'Maintain clean recipient data in Excel (Name, ID, Course, Date).',
          'Link Excel sheet to MS Word template via Mailings → Select Recipients.',
          'Preview merged records and export individual PDFs in one click.'
        ],
        practicalExample: 'Generate 120 student admit cards in under 2 minutes with zero manual copy-paste.',
        keyTakeaway: 'Automation eliminates clerical typos and saves hours every week.'
      }
    ],
    seoTitle: 'Office Expert Course — MS Office & AI Productivity | Empower Educare',
    seoDescription: 'Become workplace-ready in MS Word, Excel, PowerPoint, Google Workspace, and AI office tools in 3 months at Empower Educare.'
  },
  {
    id: 'crs-boc',
    slug: 'boc-basic-of-computer',
    code: 'BOC',
    title: 'BOC (Basics of Computer & Digital Skills)',
    tagline: 'Friendly, confidence-building computer foundation for absolute beginners of every age.',
    category: 'Computer & IT',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 2,
    durationLabel: '2 Months',
    onlineFee: 999,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1000,
    onlineAccessDuration: '6 Months Online Access',
    offlineAccessNote: 'Optional Varanasi campus computer lab billed separately at ₹1,000/month.',
    aiPowered: true,
    aiIntegrationDetail: 'Safe introduction to using everyday AI search, translation, and learning assistants responsibly (Free till Consumed Daily Limits).',
    featured: false,
    introduction: 'Removes computer hesitation completely. Covers hardware/software understanding, Windows navigation, typing basics, safe internet & UPI/e-governance usage, email, and introductory Word & Excel.',
    learningOutcomes: [
      'Operate Windows PCs, organize folders, manage USB/cloud files confidently.',
      'Use Email, online government portals, digital payments, and cyber safety practices.',
      'Create basic letters, tables, and personal budgets in Word and Excel.'
    ],
    highlights: ['Step-by-Step Patient Instruction', 'Cyber Safety & Digital Governance Module', 'White-Label Beginner PDF & Visual PPTs'],
    whoShouldJoin: ['School students & first-time computer learners', 'Homemakers & senior citizens', 'Small shopkeepers going digital'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Computer Hardware, Windows & Typing Fundamentals',
        topics: ['Parts of Computer & Operating System', 'File & Folder Organization', 'Keyboard Shortcuts & Paint/Notepad'],
        practicalLab: 'Organize a personal digital document archive cleanly.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Internet, Email, Cyber Safety & Office Intro',
        topics: ['Safe Browsing, Gmail & Attachments', 'Online Forms, DigiLocker & UPI Safety', 'Intro to Word, Excel & Safe AI Tools'],
        practicalLab: 'Compose formal emails with PDF attachments and fill online portals accurately.'
      }
    ],
    practicalTraining: ['Daily guided hands-on computer lab practice'],
    projectsAndAssignments: ['Digital Literacy Practical Checklist'],
    learningMaterials: ['Beginner Visual Computer Guide PDF', 'Branded Illustrated PPTs'],
    certificateAndAssessment: 'Practical Skills Check + Empower Educare Certificate.',
    careerOpportunities: ['Foundation for ADFA, CCC & Office Expert', 'Digital Self-Reliance'],
    faqs: [
      {
        question: 'I have never used a computer before. Can I join BOC?',
        answer: 'Absolutely. BOC is designed specifically for first-time computer learners starting from mouse and keyboard basics.'
      }
    ],
    whiteLabelPdfTitle: 'BOC — Illustrated Beginner Computer & Cyber Safety Guide',
    whiteLabelPptTitle: 'BOC — Windows Navigation & Safe Digital Payments',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'Digital Safety Rules for Everyday Internet Users',
        subtitle: 'Module 02 · Cyber Hygiene',
        bulletPoints: [
          'Never share OTPs, UPI PINs, or remote-access codes with unknown callers.',
          'Verify HTTPS padlock and official domain spelling before entering credentials.',
          'Keep strong unique passwords and enable 2-Step Verification on Gmail.'
        ],
        practicalExample: 'Always check official ".gov.in" domain before submitting Aadhaar or exam application forms.',
        keyTakeaway: 'Smart digital habits keep your finances and personal identity safe.'
      }
    ],
    seoTitle: 'BOC Basic of Computer Course for Beginners | Empower Educare',
    seoDescription: 'Start learning computers from scratch in 2 months: Windows, Internet, Email, Cyber Safety, Office basics, and AI introduction at Empower Educare.'
  },
  {
    id: 'crs-ccc',
    slug: 'ccc-course-on-computer-concepts',
    code: 'CCC',
    title: 'CCC (Course on Computer Concepts — Exam & Practical)',
    tagline: 'Structured 3-month preparation aligned with NIELIT CCC syllabus plus 1,000+ chapter-wise practice MCQs.',
    category: 'Computer & IT',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 3,
    durationLabel: '3 Months',
    onlineFee: 1499,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '6 Months Online + Mock Test Portal Access',
    offlineAccessNote: 'Optional Varanasi classroom & exam lab billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI concept summarizer & chapter-wise MCQ revision prompts (Free till Consumed Daily Limits).',
    featured: true,
    introduction: 'Essential computer qualification for UP & Central Government jobs (UPSSSC, Lekhpal, Junior Assistant, Banking & State exams). Combines LibreOffice Writer/Calc/Impress mastery with authentic CBT mock tests.',
    learningOutcomes: [
      'Master every chapter of the latest NIELIT CCC syllabus including LibreOffice & Digital Finance.',
      'Score high in 100-question CBT online exams through timed mock test practice.',
      'Apply practical e-Governance, networking, and cybersecurity skills on the job.'
    ],
    highlights: ['100% Updated NIELIT LibreOffice Syllabus', '15 Full-Length Timed CBT Mock Tests', 'Bilingual Hindi/English Concept Notes'],
    whoShouldJoin: ['Government job aspirants (UPSSSC, Police, Clerical)', 'College students needing verified computer certification'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Computer Concepts, OS & LibreOffice Suite',
        topics: ['Introduction to Computer & Operating Systems', 'LibreOffice Writer (Word Processing)', 'LibreOffice Calc (Spreadsheets) & Impress'],
        practicalLab: 'LibreOffice shortcut & formula drill sheets.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Internet, E-Governance, Digital Finance & FutureSkills',
        topics: ['Networking, WWW & Email', 'UMANG, DigiLocker, AEPS, UPI & NEFT/RTGS', 'Cyber Security, IoT, Cloud & AI Overview'],
        practicalLab: '10 full 100-MCQ timed CCC exam simulations.'
      }
    ],
    practicalTraining: ['Weekly CBT exam lab simulations', 'LibreOffice practical assignments'],
    projectsAndAssignments: ['5 High-Score CBT Mock Benchmarks (Target 80%+)'],
    learningMaterials: ['CCC Complete Bilingual PDF Book', 'Chapter-wise Branded Revision PPTs', '1,000+ Solved MCQ Bank'],
    certificateAndAssessment: 'Institute Completion Certificate + Full Guidance for NIELIT CCC Government Exam.',
    careerOpportunities: ['UPSSSC & State Government Clerical Roles', 'Junior Assistant & Data Entry Positions'],
    faqs: [
      {
        question: 'Does this cover LibreOffice instead of old MS Office questions?',
        answer: 'Yes! Current NIELIT CCC exams test LibreOffice Writer, Calc, and Impress shortcuts extensively, and our curriculum covers all of them thoroughly.'
      }
    ],
    whiteLabelPdfTitle: 'CCC Exam Master — 100 High-Yield LibreOffice Shortcuts PDF',
    whiteLabelPptTitle: 'CCC Rapid Revision — Digital Finance & FutureSkills Deck',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'CCC Exam Focus: LibreOffice Calc & Writer Shortcuts',
        subtitle: 'Module 01 · High-Frequency Exam Questions',
        bulletPoints: [
          'LibreOffice Writer: Ctrl+Shift+P (Superscript), Ctrl+Shift+B (Subscript), Ctrl+F12 (Insert Table).',
          'LibreOffice Calc: Maximum rows = 1,048,576; Default file extension = .ods.',
          'LibreOffice Impress: F5 starts slideshow from first slide; Extension = .odp.'
        ],
        practicalExample: 'Exam MCQ: What is the shortcut to insert a comment in LibreOffice Calc? Answer: Ctrl + Alt + C.',
        keyTakeaway: 'Memorizing LibreOffice extensions and shortcuts secures 20+ direct marks in CCC.'
      }
    ],
    seoTitle: 'CCC Course on Computer Concepts Preparation | Empower Educare',
    seoDescription: 'Crack the NIELIT CCC exam with Empower Educare’s 3-month LibreOffice, Digital Finance, and timed CBT mock test program.'
  },
  {
    id: 'crs-career-yatra',
    slug: 'career-yatra',
    code: 'CY-PRO',
    title: 'Career Yatra (Job Readiness & Placement Accelerator)',
    tagline: 'Structured career roadmap covering ATS resumes, LinkedIn authority, mock interviews & workplace readiness.',
    category: 'Career & Soft Skills',
    level: 'Intermediate',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 2,
    durationLabel: '2 Months',
    onlineFee: 1299,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '6 Months Online Access',
    offlineAccessNote: 'Optional Varanasi mock-interview workshops billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI ATS resume optimization checklists, mock HR interview question simulators, and cover letter builders (Free till Consumed Daily Limits).',
    featured: false,
    introduction: 'Technical skills get you shortlisted; clarity, resume positioning, and interview confidence win the offer letter. Career Yatra bridges the gap between classroom certificates and real salaries.',
    learningOutcomes: [
      'Craft an ATS-friendly resume and high-trust LinkedIn & Naukri profile.',
      'Answer technical, HR, and salary negotiation questions with structured clarity.',
      'Apply systematic job-search pipelines to land interviews faster.'
    ],
    highlights: ['1-on-1 Resume Audit Feedback', 'Recorded Mock HR & Technical Interviews', 'Direct Integration with Empower Placement Cell'],
    whoShouldJoin: ['Final-year college students', 'Freshers struggling to clear interviews', 'ADFA / CAE learners entering the job market'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Career Clarity, ATS Resume & Digital Profile',
        topics: ['Self-Assessment & Role Mapping', 'ATS-Compliant Resume Writing', 'LinkedIn, Naukri & Email Application Etiquette'],
        practicalLab: 'Publish an audited resume + complete LinkedIn profile.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Interview Mastery & First 90 Days at Work',
        topics: ['STAR Method for Behavioral Answers', 'Group Discussion & Technical Round Prep', 'Workplace Communication & Time Management'],
        practicalLab: 'Complete 3 graded mock interview panels.'
      }
    ],
    practicalTraining: ['Live mock HR & technical interview drills', 'Group discussion circles'],
    projectsAndAssignments: ['Verified Job-Ready Portfolio Pack (Resume + Cover Letter + 10 Target Applications)'],
    learningMaterials: ['Career Yatra Blueprint PDF Book', 'Top 100 Interview Answers PPT Deck'],
    certificateAndAssessment: 'Portfolio Review + Mock Interview Evaluation + Certificate.',
    careerOpportunities: ['Accelerated Placement across Accounting, Office Admin & Corporate Roles'],
    faqs: [
      {
        question: 'Can I take Career Yatra alongside ADFA or Excel Expert?',
        answer: 'Yes! Most students pair Career Yatra in the final 2 months of their diploma to maximize job offers.'
      }
    ],
    whiteLabelPdfTitle: 'Career Yatra — ATS Resume & Top 50 HR Answers Handbook',
    whiteLabelPptTitle: 'Career Yatra — Mastering the STAR Interview Framework',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'The STAR Method for Structured Interview Answers',
        subtitle: 'Module 02 · Interview Excellence',
        bulletPoints: [
          'Situation: Briefly set the real context (project, internship, or academic task).',
          'Task: Clarify your specific responsibility.',
          'Action & Result: Detail exact steps you took and the measurable outcome.'
        ],
        practicalExample: 'Instead of "I know Excel", say: "I automated a 500-row purchase reconciliation sheet using XLOOKUP, cutting checking time from 3 hours to 15 minutes."',
        keyTakeaway: 'Specific measurable outcomes build instant interviewer trust.'
      }
    ],
    seoTitle: 'Career Yatra — Job Readiness & Interview Mastery | Empower Educare',
    seoDescription: 'Prepare for corporate placements with ATS resumes, LinkedIn branding, mock interviews, and AI career workflows in Career Yatra at Empower Educare.'
  },
  {
    id: 'crs-spoken-english',
    slug: 'spoken-english',
    code: 'ENG-SPK',
    title: 'Spoken English (Workplace & Fluent Communication)',
    tagline: 'Practical spoken English designed for Hindi-medium learners to speak confidently in interviews and offices.',
    category: 'Career & Soft Skills',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 3,
    durationLabel: '3 Months',
    onlineFee: 1599,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '9 Months Online Access',
    offlineAccessNote: 'Optional Varanasi speaking-club classroom sessions billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI daily conversation role-play scripts and sentence grammar feedback templates (Free till Consumed Daily Limits).',
    featured: false,
    introduction: 'Removes hesitation and translation bottlenecks. Focuses on practical sentence framing, pronunciation clarity, workplace dialogues, email phrasing, and daily speaking practice rather than dry rote grammar.',
    learningOutcomes: [
      'Speak naturally in daily office meetings, client calls, and job interviews.',
      'Eliminate common tense, preposition, and pronunciation errors.',
      'Write clear, polite workplace emails and WhatsApp business updates.'
    ],
    highlights: ['Designed Specifically for Hindi-Medium Learners', 'Daily Role-Play & Pronunciation Practice', 'Office & Interview Dialogue Library'],
    whoShouldJoin: ['College students & job seekers', 'Working professionals wanting promotion confidence', 'Entrepreneurs handling English-speaking clients'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Functional Grammar & Hesitation Removal',
        topics: ['Practical Tense Usage for Daily Speech', 'Question Framing & Polite Requests', 'Vocabulary Building & Pronunciation Clarity'],
        practicalLab: 'Daily 10-minute structured speaking drills.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Workplace English, Emails & Interviews',
        topics: ['Self-Introduction & Explaining Skills', 'Phone Call & Meeting Etiquette', 'Formal Email & Report Writing'],
        practicalLab: '12 workplace role-play simulations.'
      }
    ],
    practicalTraining: ['Interactive speaking sessions & pronunciation feedback'],
    projectsAndAssignments: ['3-Minute Recorded Professional Pitch & Interview Simulation'],
    learningMaterials: ['Daily Spoken Phrases PDF', 'Workplace Dialogue PPT Cards'],
    certificateAndAssessment: 'Oral Fluency Evaluation + Empower Educare Certificate.',
    careerOpportunities: ['Customer Relations', 'Corporate Office & Accounts Front-Facing Roles', 'Higher Interview Conversion'],
    faqs: [
      {
        question: 'I can read English but hesitate while speaking. Will this help?',
        answer: 'Yes, this is our most common learner profile. The course focuses on active thinking-in-English and structured speaking drills from Day 1.'
      }
    ],
    whiteLabelPdfTitle: 'Spoken English — 300 Essential Workplace Sentences PDF',
    whiteLabelPptTitle: 'Spoken English — Confident Self-Introduction Blueprint',
    sampleSlides: [
      {
        slideNumber: 1,
        title: '3-Part Formula for a Confident Interview Introduction',
        subtitle: 'Module 02 · First Impressions',
        bulletPoints: [
          'Present: Your name, qualification, and core practical skill.',
          'Proof: One project, certification, or hands-on achievement.',
          'Purpose: Why this role fits your career goal.'
        ],
        practicalExample: '"Good morning, I am Priya Tiwari, a B.Com graduate certified in AI-Powered ADFA. I have practiced full GST reconciliation in TallyPrime and am excited to contribute to your accounts team."',
        keyTakeaway: 'Keep your introduction crisp (45–60 seconds) and skill-anchored.'
      }
    ],
    seoTitle: 'Spoken English Course for Workplace & Interviews | Empower Educare',
    seoDescription: 'Build fluent workplace Spoken English in 3 months with role-plays, pronunciation drills, and interview communication training at Empower Educare.'
  },
  {
    id: 'crs-pd',
    slug: 'personality-development',
    code: 'PD-PRO',
    title: 'Personality Development (PD & Executive Presence)',
    tagline: 'Build stage confidence, body language, leadership communication, and emotional intelligence.',
    category: 'Career & Soft Skills',
    level: 'Beginner',
    modes: ['Online', 'Classroom', 'Hybrid'],
    durationMonths: 2,
    durationLabel: '2 Months',
    onlineFee: 1199,
    classroomMonthlyMin: 1000,
    classroomMonthlyMax: 1200,
    onlineAccessDuration: '6 Months Online Access',
    offlineAccessNote: 'Optional Varanasi workshop sessions billed separately at ₹1,000 – ₹1,200/month.',
    aiPowered: true,
    aiIntegrationDetail: 'AI self-reflection coaching prompts and presentation script refinement workflows (Free till Consumed Daily Limits).',
    featured: false,
    introduction: 'Develops holistic personal and professional presence—combining positive body language, public speaking, corporate grooming, teamwork, and goal discipline so students stand out in every room.',
    learningOutcomes: [
      'Project calm confidence through posture, voice modulation, and eye contact.',
      'Deliver structured 5-minute presentations without stage fear.',
      'Practice professional grooming, punctuality, and collaborative leadership.'
    ],
    highlights: ['Stage-Fear Removal Activities', 'Corporate Grooming & Etiquette Guide', 'Personal Habit & Goal Architecture'],
    whoShouldJoin: ['College youth & fresh graduates', 'Aspiring team leads & managers', 'Anyone seeking stronger self-confidence'],
    syllabus: [
      {
        moduleNumber: 'Module 01',
        title: 'Self-Image, Body Language & Grooming',
        topics: ['Confidence Psychology & Limiting Beliefs', 'Posture, Eye Contact & Vocal Tone', 'Professional Dressing & First Impressions'],
        practicalLab: 'Video self-review and body-language feedback exercise.'
      },
      {
        moduleNumber: 'Module 02',
        title: 'Public Speaking, Leadership & Emotional Intelligence',
        topics: ['Structuring Short Speeches & Presentations', 'Active Listening & Conflict Resolution', 'Time Management & Daily Discipline Systems'],
        practicalLab: 'Deliver a 5-minute keynote presentation in front of peers.'
      }
    ],
    practicalTraining: ['Live speaking labs & peer feedback workshops'],
    projectsAndAssignments: ['30-Day Habit Tracker & Final Capstone Presentation'],
    learningMaterials: ['Executive Presence Handbook PDF', 'Body Language Visual PPT Deck'],
    certificateAndAssessment: 'Capstone Presentation Assessment + Certificate.',
    careerOpportunities: ['Client-Facing Roles', 'Management Trainee & Team Leadership Readiness'],
    faqs: [
      {
        question: 'Is PD helpful even for technical accounting students?',
        answer: 'Yes. Accountants regularly present financial figures to directors, auditors, and clients; strong executive presence accelerates promotions.'
      }
    ],
    whiteLabelPdfTitle: 'Personality Development — Executive Grooming & Presence PDF',
    whiteLabelPptTitle: 'Personality Development — Overcoming Stage Fear in 4 Steps',
    sampleSlides: [
      {
        slideNumber: 1,
        title: 'Four Pillars of Calm Executive Presence',
        subtitle: 'Module 01 · Non-Verbal Authority',
        bulletPoints: [
          'Balanced upright posture signals preparation before you speak a single word.',
          'Speak 15% slower than your nervous pace to improve clarity and authority.',
          'Use natural pauses instead of filler words ("um", "actually", "like").'
        ],
        practicalExample: 'Before answering a tough question, pause 2 full seconds, maintain steady eye contact, and begin with your headline point.',
        keyTakeaway: 'Composure is a trainable physical habit, not an inborn trait.'
      }
    ],
    seoTitle: 'Personality Development (PD) Course | Empower Educare',
    seoDescription: 'Develop stage confidence, body language, communication skills, and executive presence in 2 months with Empower Educare.'
  }
];
