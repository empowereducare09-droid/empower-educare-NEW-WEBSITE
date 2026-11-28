// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Footer } from '../../components/Footer';
import { AboutFounderPage } from '../../pages/AboutFounderPage';
import { ContactPage } from '../../pages/ContactPage';
import {
  EcosystemGatewaysPage,
  FreeTestsHubPage,
  PartnersFranchisePage,
  PoliciesLegalPage,
  UpdatesNoticesPage,
} from '../../pages/PublicHubPages';
import { devPreviewStore } from '../services/devPreviewData';

describe('Public Website Routes Audit & Polish (/about, /contact, /e-learning, /partners, /updates, /ecosystem, /policies)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
  });

  afterEach(() => {
    devPreviewStore.reset();
    window.localStorage.clear();
    cleanup();
    vi.restoreAllMocks();
  });

  it('/about renders complete institutional overview, credentials (ISO/IAF/MCA/MSME without NSDC), and working CTAs', () => {
    const navigate = vi.fn();
    render(<AboutFounderPage initialTab="about" navigate={navigate} />);

    expect(screen.getByText(/Institutional Recognition & Registrations/i)).toBeTruthy();
    expect(screen.getByText(/How Empower Educare Prepares Job-Ready Learners/i)).toBeTruthy();
    expect(screen.getByText(/ISO 9001:2015/i)).toBeTruthy();
    expect(screen.getByText(/IAF/i)).toBeTruthy();
    expect(screen.getByText(/MCA/i)).toBeTruthy();
    expect(screen.getByText(/MSME/i)).toBeTruthy();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(/\bNSDC\b/i);
    expect(bodyText).not.toMatch(/coming soon|staging preview/i);

    fireEvent.click(screen.getByRole('button', { name: /Explore 20 Official Courses/i }));
    expect(navigate).toHaveBeenCalledWith('/courses');

    fireEvent.click(screen.getByRole('button', { name: /Online Admission Form/i }));
    expect(navigate).toHaveBeenCalledWith('/admissions');

    fireEvent.click(screen.getByRole('button', { name: /Digital Ecosystem/i }));
    expect(navigate).toHaveBeenCalledWith('/ecosystem');
  });

  it('/contact removes staging/pending placeholder text and provides live helpdesk & verification links', () => {
    const navigate = vi.fn();
    render(<ContactPage navigate={navigate} />);

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(/Staging Preview Mode/i);
    expect(bodyText).not.toMatch(/pending owner confirmation/i);
    expect(bodyText).not.toMatch(/scheduled for an upcoming phase/i);
    expect(bodyText).not.toMatch(/\bNSDC\b/i);

    expect(screen.getByText(/Campus & Online Helpdesk/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Verify Certificate$/i }));
    expect(navigate).toHaveBeenCalledWith('/verify');

    fireEvent.click(screen.getByRole('button', { name: /Read All Policies/i }));
    expect(navigate).toHaveBeenCalledWith('/policies');
  });

  it('/e-learning preserves MCQ practice runner and showcases all 4 LMS study formats with CTAs', () => {
    const navigate = vi.fn();
    render(<FreeTestsHubPage navigate={navigate} onOpenCareerQuiz={vi.fn()} />);

    expect(screen.getByText(/Inside Empower Educare’s E-Learning Library/i)).toBeTruthy();
    expect(screen.getByText(/Read-Only E-Books/i)).toBeTruthy();
    expect(screen.getByText(/Structured PPT Decks/i)).toBeTruthy();
    expect(screen.getByText(/Concept Video Lessons/i)).toBeTruthy();
    expect(screen.getByText(/Course Topic Audios/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Student LMS Login/i }));
    expect(navigate).toHaveBeenCalledWith('/student-login');

    fireEvent.click(screen.getByRole('button', { name: /Browse Our e-Books/i }));
    expect(navigate).toHaveBeenCalledWith('/our-books');

    // Interactive quiz check still works cleanly
    const optionButtons = screen.getAllByRole('button', { name: /^A\./i });
    fireEvent.click(optionButtons[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Check Score & Explanations/i }));
    expect(screen.getByText(/Instant Assessment Result/i)).toBeTruthy();
  });

  it('/partners renders partner deliverables kit, 4-step onboarding, legacy partners, and portal CTAs', () => {
    const navigate = vi.fn();
    render(<PartnersFranchisePage navigate={navigate} />);

    expect(screen.getByText(/What Authorized Centers & B2B Partners Receive/i)).toBeTruthy();
    expect(screen.getByText(/4-Step Partner Center Onboarding Process/i)).toBeTruthy();
    expect(screen.getByText(/Authorized Regional Partner Centers/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Partner Portal Login/i }));
    expect(navigate).toHaveBeenCalledWith('/partner-login');

    fireEvent.click(screen.getByRole('button', { name: /White-Label Books Enquiry/i }));
    expect(navigate).toHaveBeenCalledWith('/contact?subject=whitelabel&source=partner-portal');
  });

  it('/updates supports category filtering, merges public notices without exposing internal faculty notices, and filters FAQs', () => {
    const navigate = vi.fn();
    render(<UpdatesNoticesPage navigate={navigate} />);

    // Public student notice from devPreviewStore is visible; internal FACULTY & BATCH_SPECIFIC notices are excluded
    expect(screen.getByText(/Monthly Practical Lab Assessment Schedule Published/i)).toBeTruthy();
    expect(screen.queryByText(/Faculty Academic Review Meeting/i)).toBeNull();
    expect(
      screen.queryByText(/Updated Excel Financial Modeling Workbook Available in LMS/i)
    ).toBeNull();

    // Category filter works
    fireEvent.click(screen.getByRole('button', { name: /^Exam Notice$/i }));
    expect(screen.getByText(/Monthly Practical Lab Assessment Schedule Published/i)).toBeTruthy();

    // FAQ search filters accurately
    const faqInput = screen.getByPlaceholderText(/Filter questions/i);
    fireEvent.change(faqInput, { target: { value: 'IFAP' } });
    expect(screen.getByText(/old IFAP Institute/i)).toBeTruthy();
    expect(screen.queryByText(/Are Online course fees and Varanasi Classroom/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Apply for New Batch/i }));
    expect(navigate).toHaveBeenCalledWith('/admissions');
  });

  it('/ecosystem showcases all 6 connected gateways and institutional governance commitments without NSDC', () => {
    const navigate = vi.fn();
    render(<EcosystemGatewaysPage navigate={navigate} />);

    expect(screen.getByText(/Empower Educare Unified Digital Ecosystem/i)).toBeTruthy();
    expect(screen.getByText(/Authorized Franchisee Partner Portal/i)).toBeTruthy();
    expect(screen.getByText(/Our e-Books & Publications Store/i)).toBeTruthy();
    expect(screen.getByText(/Ecosystem Architecture & Governance Commitments/i)).toBeTruthy();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(/\bNSDC\b/i);

    fireEvent.click(screen.getByRole('button', { name: /Open Partner Login/i }));
    expect(navigate).toHaveBeenCalledWith('/partner-login');

    fireEvent.click(screen.getByRole('button', { name: /Visit e-Books Store/i }));
    expect(navigate).toHaveBeenCalledWith('/our-books');
  });

  it('/policies renders 6 anchored policy sections without NSDC, and Footer links directly to policy anchors', () => {
    const navigate = vi.fn();
    render(<PoliciesLegalPage navigate={navigate} />);

    for (const id of [
      'fee-separation',
      'refund',
      'privacy',
      'terms',
      'ip-license',
      'assessment-legacy',
    ]) {
      expect(document.getElementById(id)).toBeTruthy();
    }

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(/\bNSDC\b/i);
    expect(bodyText).toContain('ISO 9001:2015');

    fireEvent.click(screen.getByRole('button', { name: /Verify a Certificate/i }));
    expect(navigate).toHaveBeenCalledWith('/verify');

    cleanup();
    navigate.mockClear();
    render(<Footer navigate={navigate} />);
    const footer = screen.getByRole('contentinfo');
    fireEvent.click(within(footer).getByRole('button', { name: /Privacy Policy/i }));
    expect(navigate).toHaveBeenCalledWith('/policies#privacy');
    fireEvent.click(within(footer).getByRole('button', { name: /Terms & Conditions/i }));
    expect(navigate).toHaveBeenCalledWith('/policies#terms');
    fireEvent.click(within(footer).getByRole('button', { name: /Refund Policy/i }));
    expect(navigate).toHaveBeenCalledWith('/policies#refund');
  });
});
