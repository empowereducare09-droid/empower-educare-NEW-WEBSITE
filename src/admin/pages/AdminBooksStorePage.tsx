import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookCoverArtwork } from '../../components/ebooks/BookCoverArtwork';
import {
  AUTHORIZED_PREVIEW_PARTNER_CODES,
  EBOOK_CATEGORIES,
  validateEbookCoverImageUrl,
  type AdminUpsertEbookPayload,
  type AuthorizedPartnerEbookDto,
  type EbookCategory,
  type EbookCoverTheme,
} from '../../data/ebooksCatalog';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import { formatDateTime } from '../utils/formatters';

export interface AdminBooksStorePageProps {
  readonly navigate: (path: string) => void;
}

const BOOK_CATEGORY_OPTIONS: readonly EbookCategory[] = EBOOK_CATEGORIES.filter(
  (c): c is EbookCategory => c !== 'All'
);

const COVER_THEME_OPTIONS: readonly {
  readonly value: EbookCoverTheme;
  readonly label: string;
}[] = [
  { value: 'tally_taxation', label: 'Navy & Saffron — TallyPrime / Taxation' },
  { value: 'excel_office', label: 'Deep Blue & Emerald — Office / Excel' },
  { value: 'computer_digital', label: 'Indigo & Cyan — Computer / Digital' },
  { value: 'career_management', label: 'Slate & Amber — Career / Management' },
];

interface BookFormState {
  title: string;
  subtitle: string;
  author: string;
  category: EbookCategory;
  coverTheme: EbookCoverTheme;
  coverImageUrl: string;
  edition: string;
  isbn: string;
  pages: string;
  mrpInr: string;
  offerPriceInr: string;
  summary: string;
  sampleNote: string;
  relatedCourseSlug: string;
  isActive: boolean;
  isFeatured: boolean;
}

const EMPTY_BOOK_FORM: BookFormState = {
  title: '',
  subtitle: '',
  author: 'Ashish Verma',
  category: 'TallyPrime & Taxation',
  coverTheme: 'tally_taxation',
  coverImageUrl: '',
  edition: '2026 Verified Edition',
  isbn: '',
  pages: '200',
  mrpInr: '499',
  offerPriceInr: '299',
  summary: '',
  sampleNote: '',
  relatedCourseSlug: 'cae-certified-accounting-executive',
  isActive: true,
  isFeatured: false,
};

function bookToFormState(book: AuthorizedPartnerEbookDto): BookFormState {
  return {
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    category: book.category,
    coverTheme: book.coverTheme,
    coverImageUrl: book.coverImageUrl ?? '',
    edition: book.edition,
    isbn: book.isbn,
    pages: String(book.pages),
    mrpInr: String(book.mrpInr),
    offerPriceInr: String(book.offerPriceInr),
    summary: book.summary,
    sampleNote: book.sampleExcerpt[0] ?? '',
    relatedCourseSlug: book.relatedCourseSlug,
    isActive: book.isActive,
    isFeatured: book.isFeatured,
  };
}

export function AdminBooksStorePage({ navigate }: AdminBooksStorePageProps) {
  const { hasAnyPermission } = useAdminAuth();
  const canManage = hasAnyPermission(['courses.update', 'materials.manage']);

  const [books, setBooks] = useState<readonly AuthorizedPartnerEbookDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EbookCategory>('All');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'ACTIVE' | 'HIDDEN' | 'FEATURED' | 'WITH_DOCX'
  >('ALL');

  // Add / Edit Book Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [form, setForm] = useState<BookFormState>(EMPTY_BOOK_FORM);
  const [savingBook, setSavingBook] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Partner White-Label .docx Template Modal
  const [docxModalBook, setDocxModalBook] =
    useState<AuthorizedPartnerEbookDto | null>(null);
  const [docxFileName, setDocxFileName] = useState('');
  const [docxPartnerCode, setDocxPartnerCode] = useState('EE-ADMIN-WL');
  const [docxNotes, setDocxNotes] = useState('');
  const [savingDocx, setSavingDocx] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAdminBooks();
      setBooks(res.books);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load Books & e-Books catalog.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const kpis = useMemo(() => {
    const activeCount = books.filter((b) => b.isActive).length;
    const featuredCount = books.filter((b) => b.isFeatured).length;
    const docxCount = books.filter((b) => b.partnerDocxTemplate !== null).length;
    return {
      total: books.length,
      activeCount,
      featuredCount,
      docxCount,
    };
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (statusFilter === 'ACTIVE' && !b.isActive) return false;
      if (statusFilter === 'HIDDEN' && b.isActive) return false;
      if (statusFilter === 'FEATURED' && !b.isFeatured) return false;
      if (statusFilter === 'WITH_DOCX' && !b.partnerDocxTemplate) return false;
      if (q) {
        return (
          b.title.toLowerCase().includes(q) ||
          b.subtitle.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q) ||
          (b.partnerDocxTemplate?.fileName.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [books, categoryFilter, search, statusFilter]);

  const coverUrlPreview = useMemo(() => {
    if (!form.coverImageUrl.trim()) {
      return { valid: true, normalizedUrl: null as string | null, error: null as string | null };
    }
    const res = validateEbookCoverImageUrl(form.coverImageUrl);
    return {
      valid: res.valid,
      normalizedUrl: res.normalizedUrl,
      error: res.error ?? null,
    };
  }, [form.coverImageUrl]);

  const openCreateModal = () => {
    setEditingBookId(null);
    setForm(EMPTY_BOOK_FORM);
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (book: AuthorizedPartnerEbookDto) => {
    setEditingBookId(book.id);
    setForm(bookToFormState(book));
    setFormError(null);
    setEditorOpen(true);
  };

  const openDocxModal = (book: AuthorizedPartnerEbookDto) => {
    setDocxModalBook(book);
    setDocxFileName(book.partnerDocxTemplate?.fileName ?? '');
    setDocxPartnerCode(book.partnerDocxTemplate?.updatedByPartnerCode ?? 'EE-ADMIN-WL');
    setDocxNotes(book.partnerDocxTemplate?.notes ?? '');
    setDocxError(null);
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setFormError(null);
    setNotice(null);

    const mrpInr = Math.round(Number(form.mrpInr));
    const offerPriceInr = Math.round(Number(form.offerPriceInr));
    if (!Number.isFinite(mrpInr) || mrpInr < 1) {
      setFormError('Enter a valid positive MRP (INR).');
      return;
    }
    if (!Number.isFinite(offerPriceInr) || offerPriceInr < 1) {
      setFormError('Enter a valid positive Offer Price (INR).');
      return;
    }
    if (offerPriceInr > mrpInr) {
      setFormError('Offer Price cannot exceed MRP.');
      return;
    }
    if (!coverUrlPreview.valid) {
      setFormError(coverUrlPreview.error || 'Invalid cover image URL.');
      return;
    }

    const payload: AdminUpsertEbookPayload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      author: form.author.trim() || 'Ashish Verma',
      category: form.category,
      coverTheme: form.coverTheme,
      coverImageUrl: form.coverImageUrl.trim() || null,
      edition: form.edition.trim() || '2026 Verified Edition',
      isbn: form.isbn.trim() || undefined,
      pages: Math.max(16, Math.round(Number(form.pages || 180))),
      mrpInr,
      offerPriceInr,
      summary: form.summary.trim(),
      sampleNote: form.sampleNote.trim() || undefined,
      relatedCourseSlug: form.relatedCourseSlug.trim() || undefined,
      isActive: form.isActive,
      isFeatured: form.isFeatured,
    };

    setSavingBook(true);
    try {
      if (editingBookId) {
        const res = await adminApi.updateAdminBook(editingBookId, payload);
        setBooks((prev) =>
          prev.map((b) => (b.id === res.book.id ? res.book : b))
        );
        setNotice(
          `Saved "${res.book.title}" — live on /our-books${res.book.coverImageUrl ? ' with normalized cover URL' : ''}.`
        );
      } else {
        const res = await adminApi.createAdminBook(payload);
        setBooks((prev) => [...prev, res.book]);
        setNotice(`Added new e-book "${res.book.title}" to the /our-books storefront.`);
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to save e-book.'
      );
    } finally {
      setSavingBook(false);
    }
  };

  const handleQuickToggle = async (
    book: AuthorizedPartnerEbookDto,
    field: 'isActive' | 'isFeatured'
  ) => {
    if (!canManage) return;
    setError(null);
    setNotice(null);
    try {
      const nextValue = !book[field];
      const res = await adminApi.updateAdminBook(book.id, {
        [field]: nextValue,
      });
      setBooks((prev) => prev.map((b) => (b.id === res.book.id ? res.book : b)));
      setNotice(
        field === 'isActive'
          ? `"${res.book.title}" is now ${nextValue ? 'visible' : 'hidden'} on /our-books.`
          : `"${res.book.title}" ${nextValue ? 'marked as Featured' : 'removed from Featured'}.`
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to update book visibility.'
      );
    }
  };

  const handleSaveDocxTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !docxModalBook) return;
    setDocxError(null);
    setSavingDocx(true);
    try {
      const res = await adminApi.assignAdminBookPartnerTemplate(docxModalBook.id, {
        fileName: docxFileName.trim(),
        partnerCode: docxPartnerCode.trim() || 'EE-ADMIN-WL',
        notes: docxNotes.trim() || null,
      });
      setBooks((prev) => prev.map((b) => (b.id === res.book.id ? res.book : b)));
      setNotice(
        `Assigned white-label template "${res.book.partnerDocxTemplate?.fileName}" to "${res.book.title}".`
      );
      setDocxModalBook(null);
    } catch (err) {
      setDocxError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to save partner white-label .docx template.'
      );
    } finally {
      setSavingDocx(false);
    }
  };

  const handleClearDocxTemplate = async () => {
    if (!canManage || !docxModalBook) return;
    setDocxError(null);
    setSavingDocx(true);
    try {
      const res = await adminApi.clearAdminBookPartnerTemplate(docxModalBook.id);
      setBooks((prev) => prev.map((b) => (b.id === res.book.id ? res.book : b)));
      setNotice(`Removed white-label .docx assignment from "${res.book.title}".`);
      setDocxModalBook(null);
    } catch (err) {
      setDocxError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to remove partner template.'
      );
    } finally {
      setSavingDocx(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85]">
            <BookMarked className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
            <span>Empower Educare Publications · Since 2003</span>
          </div>
          <h2 className="text-lg font-bold text-[#102A43]">
            Books &amp; e-Books Store Manager
          </h2>
          <p className="text-sm text-[#64748B]">
            Add or edit e-books for the public <span className="font-mono">/our-books</span> storefront,
            normalize Google Drive book cover URLs, toggle Featured/Active visibility, and assign
            restricted Partner white-label <span className="font-mono">.docx</span> templates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/our-books')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            View /our-books Live
          </button>
          {canManage && (
            <button
              type="button"
              data-testid="admin-add-book-btn"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add New Book
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Total Catalog Books
          </p>
          <p className="mt-1 text-2xl font-bold text-[#0B1F3A] font-mono tabular-nums">
            {kpis.total}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Active on /our-books
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {kpis.activeCount}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Featured Titles
          </p>
          <p className="mt-1 text-2xl font-bold text-[#EA580C] font-mono tabular-nums">
            {kpis.featuredCount}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Partner .docx Templates
          </p>
          <p className="mt-1 text-2xl font-bold text-[#174A85] font-mono tabular-nums">
            {kpis.docxCount}
          </p>
        </div>
      </div>

      {!canManage && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: book editing and partner <span className="font-mono">.docx</span>{' '}
            template management require <span className="font-mono">courses.update</span> or{' '}
            <span className="font-mono">materials.manage</span>.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Security Reminder Banner */}
      <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A] flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#174A85]" />
        <p>
          <strong>Content &amp; White-Label Protection:</strong> Cover image links shared from
          Google Drive are normalized automatically to safe CDN URLs. Partner white-label{' '}
          <span className="font-mono">.docx</span> templates stay strictly restricted to authorized
          Admin &amp; Partner roles and are never exposed on the public storefront.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by book title, subtitle, category, or .docx template…"
            aria-label="Search books catalog"
            className="w-full rounded-md border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by book category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'All' | EbookCategory)
            }
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
          >
            <option value="All">All Categories</option>
            {BOOK_CATEGORY_OPTIONS.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by visibility status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as
                  | 'ALL'
                  | 'ACTIVE'
                  | 'HIDDEN'
                  | 'FEATURED'
                  | 'WITH_DOCX'
              )
            }
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active on Storefront</option>
            <option value="HIDDEN">Hidden / Inactive</option>
            <option value="FEATURED">Featured Only</option>
            <option value="WITH_DOCX">With Partner .docx Template</option>
          </select>
        </div>
      </div>

      {/* Books Table */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Loading Books &amp; e-Books catalog…
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            No books match the current filters.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Book &amp; Cover</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Pricing (INR)</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3">Partner .docx Template</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredBooks.map((book) => (
                <tr
                  key={book.id}
                  data-testid={`admin-book-row-${book.id}`}
                  className="hover:bg-[#F8FAFC]/80"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 min-w-[240px]">
                      <div className="w-11 h-14 rounded overflow-hidden border border-[#E2E8F0] shrink-0">
                        <BookCoverArtwork
                          title={book.title}
                          number={book.number}
                          category={book.category}
                          author={book.author}
                          edition={book.edition}
                          coverTheme={book.coverTheme}
                          coverImageUrl={book.coverImageUrl}
                          compact
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-[#174A85]">
                            #{book.number}
                          </span>
                          <p className="font-bold text-[#0B1F3A] truncate">
                            {book.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-[#64748B] truncate max-w-[260px]">
                          {book.subtitle}
                        </p>
                        <p className="text-[10px] text-[#64748B] mt-0.5">
                          {book.coverImageUrl ? 'Custom Cover Linked' : 'Styled Cover'} ·{' '}
                          {book.pages} pages
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[#334155]">
                    {book.category}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-mono">
                    <div className="font-bold text-[#0B1F3A]">
                      ₹{book.offerPriceInr.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-[#64748B] line-through">
                      MRP ₹{book.mrpInr.toLocaleString('en-IN')}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col gap-1.5 items-start">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => void handleQuickToggle(book, 'isActive')}
                        data-testid={`toggle-active-${book.id}`}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer disabled:cursor-not-allowed ${
                          book.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-300 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {book.isActive ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        {book.isActive ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => void handleQuickToggle(book, 'isFeatured')}
                        data-testid={`toggle-featured-${book.id}`}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer disabled:cursor-not-allowed ${
                          book.isFeatured
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {book.isFeatured ? 'Featured' : 'Standard'}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {book.partnerDocxTemplate ? (
                      <div className="space-y-0.5 max-w-[220px]">
                        <p className="font-mono text-[11px] font-semibold text-[#174A85] truncate">
                          {book.partnerDocxTemplate.fileName}
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          Code: {book.partnerDocxTemplate.updatedByPartnerCode} ·{' '}
                          {formatDateTime(book.partnerDocxTemplate.updatedAt)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">Not assigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => openEditModal(book)}
                        data-testid={`edit-book-${book.id}`}
                        className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => openDocxModal(book)}
                        data-testid={`manage-docx-${book.id}`}
                        className="inline-flex items-center gap-1 rounded border border-[#174A85]/40 bg-[#EFF6FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#174A85] hover:bg-[#DBEAFE] disabled:opacity-50 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Partner .docx
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Book Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingBookId ? 'Edit e-Book' : 'Add New e-Book'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 overflow-y-auto"
        >
          <form
            onSubmit={(e) => void handleSaveBook(e)}
            className="w-full max-w-2xl rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-2xl space-y-4 my-6"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  {editingBookId ? 'Edit e-Book Details' : 'Add New Book to /our-books'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Saved edits persist to localStorage / API and update /our-books immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close book editor"
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-book-title"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Book Title *
                </label>
                <input
                  id="admin-book-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. TallyPrime GST Practical Guide"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-book-category"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Category *
                </label>
                <select
                  id="admin-book-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      category: e.target.value as EbookCategory,
                    }))
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                >
                  {BOOK_CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-book-subtitle"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Subtitle *
              </label>
              <input
                id="admin-book-subtitle"
                type="text"
                required
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                placeholder="Concise subtitle shown under book title"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="admin-book-mrp"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  MRP (INR ₹) *
                </label>
                <input
                  id="admin-book-mrp"
                  type="number"
                  min={1}
                  required
                  value={form.mrpInr}
                  onChange={(e) => setForm((f) => ({ ...f, mrpInr: e.target.value }))}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-book-offer"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Offer Price (INR ₹) *
                </label>
                <input
                  id="admin-book-offer"
                  type="number"
                  min={1}
                  required
                  value={form.offerPriceInr}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, offerPriceInr: e.target.value }))
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-book-pages"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Pages
                </label>
                <input
                  id="admin-book-pages"
                  type="number"
                  min={16}
                  value={form.pages}
                  onChange={(e) => setForm((f) => ({ ...f, pages: e.target.value }))}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-book-cover-url"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Cover Image URL (Supports Google Drive Share Link)
                </label>
                <input
                  id="admin-book-cover-url"
                  type="text"
                  value={form.coverImageUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, coverImageUrl: e.target.value }))
                  }
                  placeholder="https://drive.google.com/file/d/.../view or /images/..."
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0B1F3A]"
                />
                {form.coverImageUrl.trim() && (
                  <p
                    className={`mt-1 text-[11px] flex items-center gap-1 ${
                      coverUrlPreview.valid ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    <ImageIcon className="h-3 w-3 shrink-0" />
                    {coverUrlPreview.valid
                      ? `Normalized: ${coverUrlPreview.normalizedUrl}`
                      : coverUrlPreview.error}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="admin-book-theme"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Fallback Cover Theme
                </label>
                <select
                  id="admin-book-theme"
                  value={form.coverTheme}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      coverTheme: e.target.value as EbookCoverTheme,
                    }))
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  {COVER_THEME_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-book-summary"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Short Description *
              </label>
              <textarea
                id="admin-book-summary"
                rows={2}
                required
                value={form.summary}
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                placeholder="Describe what learners gain from this book…"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-book-sample"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Free Sample Preview Note (Public Excerpt)
              </label>
              <textarea
                id="admin-book-sample"
                rows={2}
                value={form.sampleNote}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sampleNote: e.target.value }))
                }
                placeholder="Short free preview excerpt displayed in the Sample Preview modal (full chapters remain protected)…"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                />
                Active (Visible on /our-books)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isFeatured: e.target.checked }))
                  }
                />
                Featured Title
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBook}
                data-testid="save-admin-book-btn"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {savingBook
                  ? 'Saving…'
                  : editingBookId
                    ? 'Save Book Changes'
                    : 'Create & Publish Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Partner White-Label .docx Template Assignment Modal */}
      {docxModalBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Partner White-Label DOCX Template"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4"
        >
          <form
            onSubmit={(e) => void handleSaveDocxTemplate(e)}
            className="w-full max-w-lg rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                  Restricted Authorized Partner / Admin Control
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Partner White-Label .docx Template
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Book: <strong>{docxModalBook.title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocxModalBook(null)}
                aria-label="Close partner template modal"
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {docxError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{docxError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-docx-filename"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Controlled White-Label .docx Filename *
              </label>
              <input
                id="admin-docx-filename"
                type="text"
                required
                value={docxFileName}
                onChange={(e) => setDocxFileName(e.target.value)}
                placeholder="e.g. Partner_Institute_TallyPrime_WhiteLabel.docx"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0B1F3A]"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Raw Google Drive URLs and public links are strictly blocked. Provide the verified
                vault <span className="font-mono">.docx</span> filename only.
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-docx-partner-code"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Authorized Partner / Admin Code
              </label>
              <select
                id="admin-docx-partner-code"
                value={docxPartnerCode}
                onChange={(e) => setDocxPartnerCode(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0B1F3A]"
              >
                {AUTHORIZED_PREVIEW_PARTNER_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="admin-docx-notes"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                White-Label Co-Branding Notes (Optional)
              </label>
              <textarea
                id="admin-docx-notes"
                rows={2}
                value={docxNotes}
                onChange={(e) => setDocxNotes(e.target.value)}
                placeholder="e.g. Authorized Varanasi franchise edition with editable header/footer."
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
              {docxModalBook.partnerDocxTemplate ? (
                <button
                  type="button"
                  disabled={savingDocx}
                  onClick={() => void handleClearDocxTemplate()}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Template
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDocxModalBook(null)}
                  className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDocx}
                  data-testid="save-partner-docx-btn"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingDocx ? 'Saving…' : 'Save Partner Template'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
