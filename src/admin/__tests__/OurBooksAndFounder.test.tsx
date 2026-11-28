// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FounderPage } from '../../pages/FounderPage';
import { OurBooksPage } from '../../pages/OurBooksPage';
import { devPreviewStore } from '../services/devPreviewData';
import { clearDevPreviewBundle } from '../services/devPreviewPersistence';

describe('Our e-Books Storefront + Cart Checkout (/our-books) & FounderPage (/founder)', () => {
  beforeEach(() => {
    clearDevPreviewBundle();
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('seeds all 16 authored books with covers, MRP vs Offer Price, search, category filters, and zero public raw Drive/.docx exposure', () => {
    const navigate = vi.fn();
    render(<OurBooksPage navigate={navigate} />);

    const expected16Books = [
      'TallyPrime Ultimate Vol 1 & 2',
      'TallyPrime Basic Pro',
      'Taxation Expert with TallyPrime',
      'TallyPrime Essential',
      'Personality Development',
      'Sales Management',
      'Basics of Computer',
      'Course on Computer Concepts',
      'Digital Marketing Navigator',
      'Digital Detox',
      'Career Counselor',
      'Career Yatra',
      'Spoken English Essential Vol 1 & 2',
      'HR Management',
      'Excel Expert',
      'MS Office Expert',
    ];

    for (const title of expected16Books) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeTruthy();
    }

    // Security check: public DOM never exposes raw Drive links or internal .docx templates
    const pageText = document.body.textContent ?? '';
    expect(pageText).not.toMatch(/drive\.google\.com/i);
    expect(pageText).not.toMatch(/WhiteLabel\.docx/i);
    expect(pageText).toMatch(/Since 2003/);
    expect(pageText).not.toMatch(/20\+\s*years|22\+\s*years|23\+\s*years/i);

    // Filter by category
    fireEvent.click(screen.getByRole('button', { name: /Office & Excel \(2\)/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Excel Expert' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'MS Office Expert' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Career Yatra' })).toBeNull();

    // Reset filter and test search
    fireEvent.click(screen.getByRole('button', { name: /^All \(16\)/i }));
    fireEvent.change(screen.getByLabelText(/Search authored books/i), {
      target: { value: 'Taxation' },
    });
    expect(
      screen.getByRole('heading', { level: 2, name: 'Taxation Expert with TallyPrime' })
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Digital Detox' })).toBeNull();
  });

  it('supports Sample Preview, ADD to bag, Buy It Now, coupon checkout, and unlocks Protected e-Book Reader with light watermark', async () => {
    const navigate = vi.fn();
    render(<OurBooksPage navigate={navigate} />);

    // Open Sample Preview modal on TallyPrime Ultimate Vol 1 & 2
    const tallyCard = screen.getByTestId('ebook-card-tallyprime-ultimate-vol-1-2');
    fireEvent.click(within(tallyCard).getByRole('button', { name: /Sample Preview/i }));

    const previewDialog = screen.getByRole('dialog', {
      name: /TallyPrime Ultimate Vol 1 & 2 — Sample Preview/i,
    });
    expect(within(previewDialog).getByText(/Free Sample Excerpt/i)).toBeTruthy();
    expect(within(previewDialog).getByText(/Table of Contents/i)).toBeTruthy();

    // Click ADD to Bag inside preview modal, then close modal
    fireEvent.click(within(previewDialog).getByRole('button', { name: /ADD to Bag/i }));
    expect(screen.getByTestId('book-cart-count').textContent).toBe('1');
    fireEvent.click(within(previewDialog).getByRole('button', { name: /Close sample preview/i }));

    // Click Buy It Now on Excel Expert -> opens Book Cart & Checkout drawer with 2 items
    const excelCard = screen.getByTestId('ebook-card-excel-expert');
    fireEvent.click(within(excelCard).getByRole('button', { name: /Buy It Now/i }));

    const cartDialog = screen.getByRole('dialog', { name: /Book Cart and Checkout/i });
    expect(screen.getByTestId('book-cart-count').textContent).toBe('2');

    // Apply coupon EMPOWER10 (449 + 279 = 728 -> 10% off = 73 -> Net 655)
    fireEvent.change(within(cartDialog).getByLabelText(/Promo Coupon Code/i), {
      target: { value: 'EMPOWER10' },
    });
    fireEvent.click(within(cartDialog).getByRole('button', { name: /^Apply$/i }));
    expect(within(cartDialog).getByText(/EMPOWER10 applied/i)).toBeTruthy();
    expect(within(cartDialog).getByTestId('cart-net-payable').textContent).toBe('₹655');

    // Fill buyer details & complete checkout
    fireEvent.change(within(cartDialog).getByLabelText(/Buyer Full Name/i), {
      target: { value: 'Ananya Tiwari' },
    });
    fireEvent.change(within(cartDialog).getByLabelText(/Mobile Number \(\+91\)/i), {
      target: { value: '9876543210' },
    });
    fireEvent.change(within(cartDialog).getByLabelText(/Email Address/i), {
      target: { value: 'ananya.tiwari@example.com' },
    });
    fireEvent.click(within(cartDialog).getByTestId('complete-ebook-checkout-btn'));

    // Order confirmed & unlocked
    await waitFor(() => {
      expect(
        within(cartDialog).getByText(/Order Confirmed & Protected e-Books Unlocked/i)
      ).toBeTruthy();
    });

    // Launch Protected e-Book Reader directly from order confirmation
    const readBtns = within(cartDialog).getAllByRole('button', {
      name: /Read Protected e-Book/i,
    });
    fireEvent.click(readBtns[0]!);

    const readerDialog = screen.getByRole('dialog', {
      name: /Protected e-Book Reader/i,
    });
    expect(within(readerDialog).getByTestId('reader-light-watermark').textContent).toMatch(
      /Ananya Tiwari.*\+91 9876543210/i
    );
    expect(within(readerDialog).getByText(/View-Only Protected Edition/i)).toBeTruthy();
  });

  it('restricts cover Google Drive normalization and partner white-label .docx attachment to authorized partner/admin codes and persists state', () => {
    const navigate = vi.fn();
    render(<OurBooksPage navigate={navigate} />);

    fireEvent.click(
      screen.getByRole('button', { name: /Partner \/ Admin White-Label/i })
    );
    const partnerDialog = screen.getByRole('dialog', {
      name: /Partner and Admin White-Label Book Manager/i,
    });

    // Unauthorized code rejected
    fireEvent.change(within(partnerDialog).getByLabelText(/Authorized Partner or Admin Code/i), {
      target: { value: 'RANDOM-GUEST' },
    });
    fireEvent.click(
      within(partnerDialog).getByRole('button', { name: /Verify Partner \/ Admin Access/i })
    );
    expect(within(partnerDialog).getByRole('alert').textContent).toMatch(/Access denied/i);

    // Authorized partner code unlocks manager
    fireEvent.change(within(partnerDialog).getByLabelText(/Authorized Partner or Admin Code/i), {
      target: { value: 'EE-PTR-VNS-01' },
    });
    fireEvent.click(
      within(partnerDialog).getByRole('button', { name: /Verify Partner \/ Admin Access/i })
    );
    expect(within(partnerDialog).getByText(/Authorized Session:/i)).toBeTruthy();

    // Google Drive single-file cover URL normalizes to lh3.googleusercontent.com/d/<ID>
    fireEvent.change(within(partnerDialog).getByLabelText(/Book Cover Image URL/i), {
      target: { value: 'https://drive.google.com/file/d/bookCoverId7788/view?usp=sharing' },
    });
    fireEvent.click(
      within(partnerDialog).getByRole('button', { name: /Save Normalized Cover URL/i })
    );
    expect(within(partnerDialog).getByRole('status').textContent).toMatch(
      /Cover image updated & normalized/i
    );

    // Raw Drive URL blocked for .docx template field
    fireEvent.change(
      within(partnerDialog).getByLabelText(/Partner White-Label DOCX Template Filename/i),
      { target: { value: 'https://drive.google.com/file/d/secretDoc/view' } }
    );
    fireEvent.click(
      within(partnerDialog).getByRole('button', { name: /Attach White-Label \.docx Template/i })
    );
    expect(within(partnerDialog).getByRole('alert').textContent).toMatch(
      /Raw URLs and Google Drive links are blocked/i
    );

    // Valid controlled .docx filename succeeds & persists across reloadFromStorage
    fireEvent.change(
      within(partnerDialog).getByLabelText(/Partner White-Label DOCX Template Filename/i),
      { target: { value: 'Varanasi_Partner_TallyPrime_Edition.docx' } }
    );
    fireEvent.click(
      within(partnerDialog).getByRole('button', { name: /Attach White-Label \.docx Template/i })
    );
    expect(within(partnerDialog).getByRole('status').textContent).toMatch(
      /Varanasi_Partner_TallyPrime_Edition\.docx/i
    );

    // Reload from localStorage and verify normalized cover + partner .docx persisted
    devPreviewStore.reloadFromStorage();
    const persistedBooks = devPreviewStore.listAuthorizedPartnerEbooks('EE-PTR-VNS-01');
    expect(persistedBooks[0]?.coverImageUrl).toBe(
      'https://lh3.googleusercontent.com/d/bookCoverId7788'
    );
    expect(persistedBooks[0]?.partnerDocxTemplate?.fileName).toBe(
      'Varanasi_Partner_TallyPrime_Edition.docx'
    );
  });

  it('renders dedicated FounderPage (/founder) with Ashish Verma full background, Varanasi roots, Aptech 2010, Guest Faculty, sister ventures, and 16 authored books', () => {
    const navigate = vi.fn();
    render(<FounderPage navigate={navigate} />);

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/Varanasi/);
    expect(text).toMatch(/PGDCA/);
    expect(text).toMatch(/M\.Sc\. IT/);
    expect(text).toMatch(/Tally Certified Professional/i);
    expect(text).toMatch(/ICB, London/);
    expect(text).toMatch(/Aptech Learning/);
    expect(text).toMatch(/New Delhi/);
    expect(text).toMatch(/2010/);
    expect(text).toMatch(/SMS College/);
    expect(text).toMatch(/Jeevandeep College/);
    expect(text).toMatch(/Ashoka Institute/);
    expect(text).toMatch(/Empower Educare India Pvt\. Ltd\./);
    expect(text).toMatch(/IFAP Institute/);
    expect(text).toMatch(/Since 2003/);
    expect(text).toMatch(/Nichibagh, Varanasi/);
    expect(text).toMatch(/Advertify\.in/);
    expect(text).toMatch(/2021/);
    expect(text).toMatch(/The Accountant Chamber/);
    expect(text).not.toMatch(/20\+\s*years|22\+\s*years|23\+\s*years/i);

    fireEvent.click(screen.getByRole('button', { name: /Explore Our e-Books Store/i }));
    expect(navigate).toHaveBeenCalledWith('/our-books');
  });
});
