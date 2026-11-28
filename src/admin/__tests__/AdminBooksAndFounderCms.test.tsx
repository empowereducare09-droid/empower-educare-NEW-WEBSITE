// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FounderPage } from '../../pages/FounderPage';
import { OurBooksPage } from '../../pages/OurBooksPage';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { adminApi, clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { clearDevPreviewBundle } from '../services/devPreviewPersistence';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Admin Books & e-Books Store Manager (/admin/books) & Founder Profile CMS (/admin/cms)', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    clearDevPreviewBundle();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('exposes Books & e-Books in Admin sidebar, creates/edits a book with Google Drive cover normalization & Partner .docx template, reflects live on /our-books, and survives reload + JSON backup/restore', async () => {
    render(<TestAdminHarness initialPath="/admin" />);

    // Sidebar button exists and navigates to /admin/books
    const booksNavBtn = await screen.findByRole('button', {
      name: /Books & e-Books/i,
    });
    fireEvent.click(booksNavBtn);

    await screen.findByRole('heading', {
      level: 2,
      name: /Books & e-Books Store Manager/i,
    });

    // Verify all 16 seeded books load
    expect(screen.getByTestId('admin-book-row-ebook-01')).toBeTruthy();
    expect(screen.getByTestId('admin-book-row-ebook-16')).toBeTruthy();

    // 1. Add a new book with a Google Drive cover link
    fireEvent.click(screen.getByTestId('admin-add-book-btn'));
    const addDialog = await screen.findByRole('dialog', {
      name: /Add New e-Book/i,
    });
    fireEvent.change(within(addDialog).getByLabelText(/Book Title/i), {
      target: { value: 'GST Return Filing Masterclass' },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Subtitle/i), {
      target: { value: 'Practical GSTR-1, GSTR-2B & GSTR-3B Workbook' },
    });
    fireEvent.change(within(addDialog).getByLabelText(/MRP \(INR/i), {
      target: { value: '599' },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Offer Price/i), {
      target: { value: '349' },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Cover Image URL/i), {
      target: {
        value: 'https://drive.google.com/file/d/1BookCoverTestId999/view?usp=sharing',
      },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Short Description/i), {
      target: {
        value: 'Hands-on GST return preparation manual authored for Indian businesses.',
      },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Free Sample Preview Note/i), {
      target: {
        value: 'Includes free preview chapter on invoice matching and GSTR-2B reconciliation.',
      },
    });

    fireEvent.click(
      within(addDialog).getByRole('button', { name: /Create & Publish Book/i })
    );

    await waitFor(() => {
      expect(
        screen.getAllByText(/GST Return Filing Masterclass/i).length
      ).toBeGreaterThan(0);
    });

    // 2. Toggle Active OFF for ebook-16 so it hides from /our-books
    fireEvent.click(screen.getByTestId('toggle-active-ebook-16'));
    await waitFor(() => {
      expect(screen.getByTestId('toggle-active-ebook-16').textContent).toMatch(
        /Hidden/i
      );
    });

    // 3. Assign Partner .docx template to ebook-01 (and verify raw Drive URL is blocked)
    fireEvent.click(screen.getByTestId('manage-docx-ebook-01'));
    const docxDialog = await screen.findByRole('dialog', {
      name: /Manage Partner White-Label DOCX Template/i,
    });

    // Reject raw Google Drive URL
    fireEvent.change(
      within(docxDialog).getByLabelText(/Controlled White-Label .docx Filename/i),
      {
        target: { value: 'https://drive.google.com/file/d/rawleak/view' },
      }
    );
    fireEvent.click(within(docxDialog).getByTestId('save-partner-docx-btn'));
    await waitFor(() => {
      expect(within(docxDialog).getByRole('alert')).toBeTruthy();
    });

    // Accept valid controlled .docx filename
    fireEvent.change(
      within(docxDialog).getByLabelText(/Controlled White-Label .docx Filename/i),
      {
        target: { value: 'TallyPrime_Ultimate_Partner2026_WhiteLabel.docx' },
      }
    );
    fireEvent.click(within(docxDialog).getByTestId('save-partner-docx-btn'));

    await waitFor(() => {
      expect(
        screen.getAllByText(/TallyPrime_Ultimate_Partner2026_WhiteLabel\.docx/i)
          .length
      ).toBeGreaterThan(0);
    });

    // 4. Verify persistence across simulated reload + JSON Backup/Restore
    const backup = adminApi.exportDevPreviewBackup();
    devPreviewStore.reset();
    expect(devPreviewStore.listPublicEbooks().length).toBe(16);

    adminApi.importDevPreviewBackup(backup.json);
    devPreviewStore.reloadFromStorage();

    // 5. Render public /our-books storefront and confirm live reflection + zero secret leakage
    cleanup();
    render(<OurBooksPage navigate={vi.fn()} />);

    // Newly added book appears live with normalized Google Drive cover URL
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'GST Return Filing Masterclass',
      })
    ).toBeTruthy();

    const newCoverImg = screen.getByAltText(
      /GST Return Filing Masterclass by Ashish Verma/i
    ) as HTMLImageElement;
    expect(newCoverImg.src).toContain(
      'https://lh3.googleusercontent.com/d/1BookCoverTestId999'
    );

    // Hidden book (ebook-16: MS Office Expert) is excluded from public storefront
    expect(
      screen.queryByRole('heading', { level: 2, name: 'MS Office Expert' })
    ).toBeNull();

    // Public DOM must NEVER leak raw Drive share links or internal .docx template filenames
    const publicText = document.body.textContent ?? '';
    expect(publicText).not.toMatch(/drive\.google\.com/i);
    expect(publicText).not.toMatch(
      /TallyPrime_Ultimate_Partner2026_WhiteLabel\.docx/i
    );
  });

  it('edits Ashish Verma Founder Profile in Admin CMS (/admin/cms) and updates /founder live with persistence and Since 2003 consistency', async () => {
    render(<TestAdminHarness initialPath="/admin/cms" />);

    const founderTab = await screen.findByTestId('cms-tab-founder-profile');
    fireEvent.click(founderTab);

    const headlineInput = (await screen.findByLabelText(
      /Founder Page Headline/i
    )) as HTMLInputElement;
    expect(headlineInput.value).toContain('Ashish Verma');

    fireEvent.change(headlineInput, {
      target: {
        value:
          'Ashish Verma — Founder, Director & Chief Mentor, Empower Educare India Pvt. Ltd.',
      },
    });

    const firstParaInput = screen.getByRole('textbox', {
      name: /^Biography paragraph 1$/i,
    });
    fireEvent.change(firstParaInput, {
      target: {
        value:
          'Rooted in Varanasi since 2003, Ashish Verma founded IFAP Institute at Nichibagh and grew it into Empower Educare India Pvt. Ltd.',
      },
    });

    // Add a 17th authored book entry in Founder bibliography
    fireEvent.click(screen.getByTestId('add-founder-book-btn'));
    const newBookTitleInput = screen.getByRole('textbox', {
      name: /^Book title 17$/i,
    });
    const newBookFocusInput = screen.getByRole('textbox', {
      name: /^Book focus 17$/i,
    });
    fireEvent.change(newBookTitleInput, {
      target: { value: 'AI Productivity for Commerce Students' },
    });
    fireEvent.change(newBookFocusInput, {
      target: {
        value: 'Practical office and accounting workflow automation guide.',
      },
    });

    fireEvent.click(screen.getByTestId('save-founder-profile-btn'));

    await waitFor(() => {
      expect(
        screen.getByText(/Founder profile saved and published live/i)
      ).toBeTruthy();
    });

    // Simulate reload + JSON backup/restore round-trip
    const backup = adminApi.exportDevPreviewBackup();
    devPreviewStore.reset();
    adminApi.importDevPreviewBackup(backup.json);
    devPreviewStore.reloadFromStorage();

    // Render public /founder page and verify live CMS updates
    cleanup();
    render(<FounderPage navigate={vi.fn()} />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Ashish Verma — Founder, Director & Chief Mentor, Empower Educare India Pvt\. Ltd\./i,
      })
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Rooted in Varanasi since 2003, Ashish Verma founded IFAP Institute at Nichibagh/i
      )
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'AI Productivity for Commerce Students',
      })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Authored Books by Ashish Verma \(17 Titles\)/i,
      })
    ).toBeTruthy();

    const pageText = document.body.textContent ?? '';
    expect(pageText).toMatch(/Since 2003/i);
    expect(pageText).not.toMatch(/20\+\s*years|22\+\s*years|23\+\s*years/i);
  });
});
