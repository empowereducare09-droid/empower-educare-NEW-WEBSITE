import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import { devPreviewStore } from '../admin/services/devPreviewData';
import { BookCoverArtwork } from '../components/ebooks/BookCoverArtwork';
import {
  EBOOK_CATEGORIES,
  evaluateEbookCoupon,
  type AuthorizedPartnerEbookDto,
  type EbookCategory,
  type EbookOrderRecord,
  type EbookPaymentMethod,
  type PublicEbookDto,
  type UnlockedEbookAccessDto,
} from '../data/ebooksCatalog';

interface OurBooksPageProps {
  readonly navigate: (path: string) => void;
}

type SortOption = 'featured' | 'price_asc' | 'savings_desc';
type ViewMode = 'storefront' | 'unlocked';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function OurBooksPage({ navigate }: OurBooksPageProps) {
  const [books, setBooks] = useState<readonly PublicEbookDto[]>(() =>
    devPreviewStore.listPublicEbooks()
  );
  const [unlockedIds, setUnlockedIds] = useState<readonly string[]>(() =>
    devPreviewStore.getUnlockedEbookIds()
  );
  const [orders, setOrders] = useState<readonly EbookOrderRecord[]>(() =>
    devPreviewStore.listEbookOrders()
  );

  // Storefront Filters & Search
  const [selectedCategory, setSelectedCategory] = useState<'All' | EbookCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [viewMode, setViewMode] = useState<ViewMode>('storefront');

  // Shopping Bag State (bookId -> quantity)
  const [cart, setCart] = useState<Record<string, number>>({});
  const [bagNotice, setBagNotice] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  // Checkout Form State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerMobile, setBuyerMobile] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<EbookPaymentMethod>('UPI_QR');
  const [paymentReference, setPaymentReference] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<EbookOrderRecord | null>(null);

  // Sample Preview Modal & Protected e-Book Reader Modal
  const [previewBook, setPreviewBook] = useState<PublicEbookDto | null>(null);
  const [readerAccess, setReaderAccess] = useState<UnlockedEbookAccessDto | null>(null);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);

  // Restricted Partner / Admin White-Label (.docx) & Cover Image Drawer
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [authorizedPartnerCode, setAuthorizedPartnerCode] = useState<string | null>(null);
  const [partnerAuthError, setPartnerAuthError] = useState<string | null>(null);
  const [partnerBooks, setPartnerBooks] = useState<readonly AuthorizedPartnerEbookDto[]>([]);
  const [selectedManageBookId, setSelectedManageBookId] = useState<string>('ebook-01');
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [docxFileNameDraft, setDocxFileNameDraft] = useState('');
  const [docxNotesDraft, setDocxNotesDraft] = useState('');
  const [partnerActionError, setPartnerActionError] = useState<string | null>(null);
  const [partnerActionNotice, setPartnerActionNotice] = useState<string | null>(null);

  const refreshStoreState = useCallback(() => {
    setBooks(devPreviewStore.listPublicEbooks());
    setUnlockedIds(devPreviewStore.getUnlockedEbookIds());
    setOrders(devPreviewStore.listEbookOrders());
    if (authorizedPartnerCode) {
      try {
        setPartnerBooks(
          devPreviewStore.listAuthorizedPartnerEbooks(authorizedPartnerCode)
        );
      } catch {
        setPartnerBooks([]);
      }
    }
  }, [authorizedPartnerCode]);

  // Sync live storefront edits immediately when Admin saves books
  useEffect(() => {
    const onStorefrontUpdated = () => {
      if (isAdminDevPreviewEnabled()) {
        refreshStoreState();
      }
    };
    window.addEventListener('empower:storefront-updated', onStorefrontUpdated);

    const controller = new AbortController();
    if (!isAdminDevPreviewEnabled()) {
      void fetch('/api/v1/public/books', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { books?: PublicEbookDto[] };
          if (Array.isArray(data.books)) {
            setBooks(data.books);
          }
        })
        .catch(() => {
          // Keep verified catalog fallback when offline
        });
    }

    return () => {
      window.removeEventListener('empower:storefront-updated', onStorefrontUpdated);
      controller.abort();
    };
  }, [refreshStoreState]);

  // Close overlays on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (readerAccess) setReaderAccess(null);
      else if (previewBook) setPreviewBook(null);
      else if (partnerModalOpen) setPartnerModalOpen(false);
      else if (cartDrawerOpen) setCartDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerAccess, previewBook, partnerModalOpen, cartDrawerOpen]);

  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter((book) => {
      if (viewMode === 'unlocked' && !unlockedSet.has(book.id)) return false;
      if (selectedCategory !== 'All' && book.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.subtitle.toLowerCase().includes(q) ||
        book.category.toLowerCase().includes(q) ||
        book.summary.toLowerCase().includes(q) ||
        book.isbn.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.offerPriceInr - b.offerPriceInr);
    }
    if (sortBy === 'savings_desc') {
      return [...list].sort((a, b) => b.savingsInr - a.savingsInr);
    }
    return list;
  }, [books, viewMode, unlockedSet, selectedCategory, searchQuery, sortBy]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([bookId, quantity]) => {
        const book = books.find((b) => b.id === bookId);
        return book ? { book, quantity } : null;
      })
      .filter((entry): entry is { book: PublicEbookDto; quantity: number } => entry !== null);
  }, [cart, books]);

  const totalBagQuantity = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const pricingSummary = useMemo(() => {
    const totalMrpInr = cartItems.reduce(
      (sum, item) => sum + item.book.mrpInr * item.quantity,
      0
    );
    const subtotalOfferInr = cartItems.reduce(
      (sum, item) => sum + item.book.offerPriceInr * item.quantity,
      0
    );
    const catalogueSavingsInr = Math.max(0, totalMrpInr - subtotalOfferInr);
    const couponEval = evaluateEbookCoupon(
      appliedCouponCode,
      subtotalOfferInr,
      totalBagQuantity
    );
    const couponDiscountInr = couponEval.valid ? couponEval.discountInr : 0;
    const netPayableInr = Math.max(0, subtotalOfferInr - couponDiscountInr);
    const totalSavingsInr = catalogueSavingsInr + couponDiscountInr;
    return {
      totalMrpInr,
      subtotalOfferInr,
      catalogueSavingsInr,
      couponEval,
      couponDiscountInr,
      netPayableInr,
      totalSavingsInr,
    };
  }, [cartItems, appliedCouponCode, totalBagQuantity]);

  const showTimedBagNotice = (msg: string) => {
    setBagNotice(msg);
    window.setTimeout(() => {
      setBagNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const addToBag = (book: PublicEbookDto, openCartImmediately = false) => {
    setConfirmedOrder(null);
    setCheckoutError(null);
    setCart((prev) => ({
      ...prev,
      [book.id]: Math.min(20, (prev[book.id] ?? 0) + 1),
    }));
    if (openCartImmediately) {
      setPreviewBook(null);
      setCartDrawerOpen(true);
    } else {
      showTimedBagNotice(`Added "${book.title}" to your shopping bag.`);
    }
  };

  const updateCartQuantity = (bookId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[bookId] ?? 0) + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[bookId];
        return clone;
      }
      return { ...prev, [bookId]: Math.min(20, nextQty) };
    });
  };

  const removeFromCart = (bookId: string) => {
    setCart((prev) => {
      const clone = { ...prev };
      delete clone[bookId];
      return clone;
    });
  };

  const handleApplyCoupon = () => {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setAppliedCouponCode('');
      setCouponFeedback(null);
      return;
    }
    const result = evaluateEbookCoupon(
      trimmed,
      pricingSummary.subtotalOfferInr,
      totalBagQuantity
    );
    if (result.valid && result.normalizedCode) {
      setAppliedCouponCode(result.normalizedCode);
      setCouponFeedback(result.message);
    } else {
      setAppliedCouponCode('');
      setCouponFeedback(result.message);
    }
  };

  const handleCheckoutSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    try {
      const order = devPreviewStore.completeEbookOrder({
        buyerName,
        buyerMobile,
        buyerEmail,
        paymentMethod,
        paymentReference,
        couponCode: appliedCouponCode || undefined,
        items: cartItems.map((ci) => ({
          bookId: ci.book.id,
          quantity: ci.quantity,
        })),
      });
      setConfirmedOrder(order);
      setCart({});
      setAppliedCouponCode('');
      setCouponInput('');
      setCouponFeedback(null);
      setPaymentReference('');
      refreshStoreState();
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Unable to complete order. Please review your details.'
      );
    }
  };

  const openProtectedReader = (bookId: string) => {
    try {
      const access = devPreviewStore.getProtectedEbookAccess(bookId);
      setActiveChapterIndex(0);
      setPreviewBook(null);
      setCartDrawerOpen(false);
      setReaderAccess(access);
    } catch (err) {
      showTimedBagNotice(
        err instanceof Error ? err.message : 'Purchase required to unlock full reader.'
      );
    }
  };

  const handleUnlockPartnerTools = (e: FormEvent) => {
    e.preventDefault();
    setPartnerAuthError(null);
    const code = partnerCodeInput.trim().toUpperCase();
    if (!devPreviewStore.verifyPartnerWhiteLabelAccess(code)) {
      setPartnerAuthError(
        'Access denied. Enter an authorized Empower Educare Partner or Admin code (e.g., EE-PTR-VNS-01 or EE-ADMIN-WL).'
      );
      return;
    }
    const authorizedList = devPreviewStore.listAuthorizedPartnerEbooks(code);
    setAuthorizedPartnerCode(code);
    setPartnerBooks(authorizedList);
    const first = authorizedList[0];
    if (first) {
      setSelectedManageBookId(first.id);
      setCoverUrlDraft(first.coverImageUrl ?? '');
      setDocxFileNameDraft(first.partnerDocxTemplate?.fileName ?? '');
      setDocxNotesDraft(first.partnerDocxTemplate?.notes ?? '');
    }
  };

  const handleSelectManagedBook = (bookId: string) => {
    setSelectedManageBookId(bookId);
    setPartnerActionError(null);
    setPartnerActionNotice(null);
    const match = partnerBooks.find((b) => b.id === bookId);
    if (match) {
      setCoverUrlDraft(match.coverImageUrl ?? '');
      setDocxFileNameDraft(match.partnerDocxTemplate?.fileName ?? '');
      setDocxNotesDraft(match.partnerDocxTemplate?.notes ?? '');
    }
  };

  const handleSaveCoverUrl = (e: FormEvent) => {
    e.preventDefault();
    if (!authorizedPartnerCode) return;
    setPartnerActionError(null);
    setPartnerActionNotice(null);
    try {
      const updated = devPreviewStore.updateEbookCoverImage(
        selectedManageBookId,
        coverUrlDraft.trim() || null,
        authorizedPartnerCode
      );
      setCoverUrlDraft(updated.coverImageUrl ?? '');
      refreshStoreState();
      setPartnerActionNotice(
        updated.coverImageUrl
          ? `Cover image updated & normalized for "${updated.title}".`
          : `Restored official default editorial cover for "${updated.title}".`
      );
    } catch (err) {
      setPartnerActionError(
        err instanceof Error ? err.message : 'Unable to save cover image URL.'
      );
    }
  };

  const handleSavePartnerDocx = (e: FormEvent) => {
    e.preventDefault();
    if (!authorizedPartnerCode) return;
    setPartnerActionError(null);
    setPartnerActionNotice(null);
    try {
      const updated = devPreviewStore.attachPartnerDocxTemplate(
        selectedManageBookId,
        {
          partnerCode: authorizedPartnerCode,
          fileName: docxFileNameDraft,
          notes: docxNotesDraft,
        }
      );
      refreshStoreState();
      setPartnerActionNotice(
        `Attached authorized white-label template "${updated.partnerDocxTemplate?.fileName}" to "${updated.title}".`
      );
    } catch (err) {
      setPartnerActionError(
        err instanceof Error ? err.message : 'Unable to attach .docx template.'
      );
    }
  };

  const selectedManagedBook = partnerBooks.find(
    (b) => b.id === selectedManageBookId
  );

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Editorial Storefront Hero */}
      <section
        data-surface="dark"
        className="bg-[#0B1F3A] text-white border-b border-[#174A85]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3.5 max-w-3xl">
              <p className="text-xs font-semibold text-[#F6A45B]">
                Empower Educare Publications · Authored by Ashish Verma · Since 2003
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Our e-Books &amp; Practical Study Manuals
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Explore all 16 official accounting, TallyPrime, GST taxation, Excel, computer
                concepts, Spoken English, and career manuals written from classroom mentoring in
                Nichibagh, Varanasi since 2003. Purchase online to unlock instant view-only reader
                access.
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                <span>{books.length} Authored Titles</span>
                <span aria-hidden="true">·</span>
                <span>Instant Protected Digital Access</span>
                <span aria-hidden="true">·</span>
                <span>Coupons: EMPOWER10 · STUDENT50 · CAREER15</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setPartnerModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#F6A45B]" aria-hidden="true" />
                Partner / Admin White-Label
              </button>
              <button
                type="button"
                data-testid="open-book-cart-btn"
                onClick={() => setCartDrawerOpen(true)}
                className="inline-flex items-center gap-2.5 rounded-lg bg-[#F97316] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C] transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>Shopping Bag</span>
                <span
                  data-testid="book-cart-count"
                  className="font-mono text-xs font-bold tabular-nums bg-[#0B1F3A] text-white px-2 py-0.5 rounded"
                >
                  {totalBagQuantity}
                </span>
                {pricingSummary.netPayableInr > 0 && (
                  <span className="font-mono text-xs tabular-nums text-white/95">
                    · {formatInr(pricingSummary.netPayableInr)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* First Navigation Layer: Search, Category Filters, Sort & Unlocked Library */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search authored books"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by book title, topic, or ISBN..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-4 py-2.5 text-sm text-[#0B1F3A] placeholder:text-[#64748B] focus:border-[#174A85] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Storefront vs My Unlocked Books Toggle */}
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('storefront')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'storefront'
                      ? 'bg-white text-[#0B1F3A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0B1F3A]'
                  }`}
                >
                  All Books ({books.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('unlocked')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'unlocked'
                      ? 'bg-white text-[#0B1F3A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0B1F3A]'
                  }`}
                >
                  My Unlocked e-Books ({unlockedIds.length})
                </button>
              </div>

              {/* Sort Select */}
              <label className="flex items-center gap-2 text-xs font-medium text-[#475569]">
                <span className="whitespace-nowrap">Sort by</span>
                <select
                  aria-label="Sort books"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] focus:border-[#174A85] focus:outline-none cursor-pointer"
                >
                  <option value="featured">Featured Order</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="savings_desc">Highest Savings</option>
                </select>
              </label>
            </div>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {EBOOK_CATEGORIES.map((category) => {
              const isActive = selectedCategory === category;
              const count =
                category === 'All'
                  ? books.length
                  : books.filter((b) => b.category === category).length;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  aria-pressed={isActive}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0B1F3A] text-white'
                      : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#0B1F3A] hover:border-[#174A85]'
                  }`}
                >
                  {category} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Catalog Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {bagNotice && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              {bagNotice}
            </span>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="font-bold text-[#0B1F3A] underline underline-offset-2 hover:text-[#174A85] cursor-pointer whitespace-nowrap"
            >
              View Bag ({totalBagQuantity}) →
            </button>
          </div>
        )}

        {filteredBooks.length === 0 ? (
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-12 text-center space-y-3">
            <BookOpen className="h-10 w-10 text-[#64748B] mx-auto" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0B1F3A]">
              {viewMode === 'unlocked'
                ? 'No Unlocked e-Books Yet'
                : 'No Matching Books Found'}
            </h2>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              {viewMode === 'unlocked'
                ? 'Add any authored e-book to your bag and complete checkout to unlock immediate protected digital access.'
                : 'Try clearing your search keyword or switching to All Books.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setViewMode('storefront');
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
            >
              Show All {books.length} Books
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => {
              const qtyInCart = cart[book.id] ?? 0;
              const isUnlocked = unlockedSet.has(book.id);
              return (
                <article
                  key={book.id}
                  data-testid={`ebook-card-${book.slug}`}
                  className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  {/* Top: Cover Artwork + Clean Unboxed Metadata */}
                  <div className="space-y-3.5">
                    <button
                      type="button"
                      onClick={() => setPreviewBook(book)}
                      aria-label={`Preview ${book.title}`}
                      className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A85] rounded-lg"
                    >
                      <BookCoverArtwork
                        title={book.title}
                        number={book.number}
                        category={book.category}
                        author={book.author}
                        edition={book.edition}
                        coverTheme={book.coverTheme}
                        coverImageUrl={book.coverImageUrl}
                      />
                    </button>

                    <div className="space-y-1.5">
                      <p className="text-xs text-[#64748B] truncate">
                        {book.isFeatured && (
                          <span className="font-semibold text-[#EA580C]">
                            Featured ·{' '}
                          </span>
                        )}
                        {book.category} · {book.pages} pages
                      </p>
                      <h2 className="text-base font-bold text-[#0B1F3A] leading-snug line-clamp-2 min-h-[2.6rem]">
                        {book.title}
                      </h2>
                      <p className="text-xs text-[#475569] line-clamp-2 min-h-[2.25rem]">
                        {book.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Bottom: Aligned Tabular Pricing & Working Actions */}
                  <div className="mt-4 pt-3.5 border-t border-[#E2E8F0] space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                          {formatInr(book.offerPriceInr)}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#64748B] line-through">
                          {formatInr(book.mrpInr)}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        Save {formatInr(book.savingsInr)}
                      </span>
                    </div>

                    {isUnlocked ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => openProtectedReader(book.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          Read Unlocked e-Book
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewBook(book)}
                          className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                        >
                          Book Details
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          {qtyInCart > 0 ? (
                            <div className="flex items-center justify-between rounded-lg border border-[#174A85] bg-[#F0F7FF] px-2 py-1">
                              <button
                                type="button"
                                aria-label={`Decrease quantity for ${book.title}`}
                                onClick={() => updateCartQuantity(book.id, -1)}
                                className="p-1 text-[#0B1F3A] hover:text-[#EA580C] cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="font-mono text-xs font-bold tabular-nums text-[#0B1F3A]">
                                {qtyInCart}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity for ${book.title}`}
                                onClick={() => updateCartQuantity(book.id, 1)}
                                className="p-1 text-[#0B1F3A] hover:text-[#EA580C] cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addToBag(book, false)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0B1F3A] bg-white px-3 py-2 text-xs font-bold text-[#0B1F3A] hover:bg-[#0B1F3A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                            >
                              ADD
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => addToBag(book, true)}
                            className="inline-flex items-center justify-center rounded-lg bg-[#F97316] px-3 py-2 text-xs font-bold text-white hover:bg-[#EA580C] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Buy It Now
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPreviewBook(book)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:border-[#174A85] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Sample Preview &amp; TOC
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Recent Completed Orders Summary Strip (if any) */}
        {orders.length > 0 && (
          <section className="rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  Your Recent e-Book Orders ({orders.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Completed orders unlock protected view-only digital access with your personal
                  buyer license watermark.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('unlocked')}
                className="text-xs font-bold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
              >
                Open My Unlocked e-Books →
              </button>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {orders.slice(0, 5).map((order) => (
                <div
                  key={order.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-mono font-bold text-[#174A85]">
                      {order.orderNumber} · {order.buyerName} ({order.buyerMobile})
                    </p>
                    <p className="text-[#475569]">
                      {order.items.map((i) => `${i.bookTitle} ×${i.quantity}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-[#0B1F3A]">
                      Paid {formatInr(order.netPayableInr)}
                    </span>
                    {order.items[0] && (
                      <button
                        type="button"
                        onClick={() => openProtectedReader(order.items[0]!.bookId)}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        Read Now
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Institutional Author & B2B White-Label Notice */}
        <section className="rounded-xl border border-[#CBD5E1] bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#174A85]">
              Empower Educare Publications · Nichibagh, Varanasi · Since 2003
            </p>
            <h2 className="text-xl font-bold text-[#0B1F3A]">
              Authored by Ashish Verma · Institutional &amp; Partner Center Editions
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Every book is mapped directly to our 20 verified career programs. Authorized
              franchisee partners and coaching institutes can license white-label study manuals
              through our authorized partner program.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/founder')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1F3A] hover:border-[#174A85] cursor-pointer whitespace-nowrap"
            >
              About Author Ashish Verma
            </button>
            <button
              type="button"
              onClick={() => navigate('/partners')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#174A85] cursor-pointer whitespace-nowrap"
            >
              Franchise &amp; B2B Licensing
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </section>

      {/* ===================================================================== */}
      {/* BOOK DETAIL & FREE SAMPLE PREVIEW MODAL                               */}
      {/* ===================================================================== */}
      {previewBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewBook.title} — Sample Preview & Details`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 backdrop-blur-[2px]"
        >
          <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-[#CBD5E1]">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-6 py-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#174A85] truncate">
                  {previewBook.category} · {previewBook.edition} · ISBN {previewBook.isbn}
                </p>
                <h2 className="text-lg font-bold text-[#0B1F3A] truncate">
                  {previewBook.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close sample preview"
                onClick={() => setPreviewBook(null)}
                className="rounded-lg p-2 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0B1F3A] cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 p-6">
              {/* Left: Cover & Specifications */}
              <div className="md:col-span-4 space-y-4">
                <BookCoverArtwork
                  title={previewBook.title}
                  number={previewBook.number}
                  category={previewBook.category}
                  author={previewBook.author}
                  edition={previewBook.edition}
                  coverTheme={previewBook.coverTheme}
                  coverImageUrl={previewBook.coverImageUrl}
                />
                <div className="space-y-1.5 text-xs text-[#475569] border-t border-[#E2E8F0] pt-3">
                  <p>
                    <strong className="text-[#0B1F3A]">Author:</strong> {previewBook.author}
                  </p>
                  <p>
                    <strong className="text-[#0B1F3A]">Pages:</strong> {previewBook.pages} pages
                  </p>
                  <p>
                    <strong className="text-[#0B1F3A]">Language:</strong> {previewBook.language}
                  </p>
                  <p>
                    <strong className="text-[#0B1F3A]">Access Format:</strong> Protected View-Only
                    Digital Reader (Light Buyer Watermark)
                  </p>
                </div>
              </div>

              {/* Right: Contiguous Purchase Module + TOC + Sample Excerpt */}
              <div className="md:col-span-8 space-y-6">
                <div className="space-y-3 pb-5 border-b border-[#E2E8F0]">
                  <p className="text-sm font-medium text-[#475569]">{previewBook.subtitle}</p>
                  <p className="text-sm text-[#334155] leading-relaxed">{previewBook.summary}</p>

                  <div className="flex flex-wrap items-baseline gap-3 pt-1">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[#0B1F3A]">
                      {formatInr(previewBook.offerPriceInr)}
                    </span>
                    <span className="font-mono text-sm tabular-nums text-[#64748B] line-through">
                      MRP {formatInr(previewBook.mrpInr)}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 tabular-nums">
                      You save {formatInr(previewBook.savingsInr)} ({previewBook.savingsPercent}%
                      off)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {unlockedSet.has(previewBook.id) ? (
                      <button
                        type="button"
                        onClick={() => openProtectedReader(previewBook.id)}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="h-4 w-4" />
                        Open Protected e-Book Reader
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => addToBag(previewBook, false)}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#0B1F3A] bg-white px-5 py-2.5 text-sm font-bold text-[#0B1F3A] hover:bg-[#0B1F3A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <ShoppingBag className="h-4 w-4" />
                          ADD to Bag
                        </button>
                        <button
                          type="button"
                          onClick={() => addToBag(previewBook, true)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#F97316] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Buy It Now
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const slug = previewBook.relatedCourseSlug;
                        setPreviewBook(null);
                        navigate(`/courses/${slug}`);
                      }}
                      className="text-xs font-bold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      View Mapped Course →
                    </button>
                  </div>
                </div>

                {/* Key Highlights */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">What You Will Master</h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-[#475569]">
                    {previewBook.highlights.map((hl) => (
                      <li key={hl} className="flex items-start gap-2">
                        <CheckCircle2
                          className="h-4 w-4 text-[#174A85] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Table of Contents */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">Table of Contents</h3>
                  <ol className="space-y-1.5 text-xs sm:text-sm text-[#334155]">
                    {previewBook.tableOfContents.map((ch, idx) => (
                      <li key={ch} className="flex items-start gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#EA580C] tabular-nums pt-0.5">
                          0{idx + 1}.
                        </span>
                        <span>{ch}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Free Public Sample Excerpt */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                      Free Sample Excerpt (Public Preview)
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Full chapters unlock after checkout
                    </span>
                  </div>
                  {previewBook.sampleExcerpt.map((para) => (
                    <p key={para} className="text-sm text-[#334155] leading-relaxed">
                      {para}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SLIDE-OVER BOOK CART & CHECKOUT DRAWER                                */}
      {/* ===================================================================== */}
      {cartDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Book Cart and Checkout"
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1F3A]/60 backdrop-blur-[1px]"
        >
          <div className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-l border-[#CBD5E1]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#F6A45B]" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-white">
                    Book Cart &amp; Instant Checkout
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {totalBagQuantity} {totalBagQuantity === 1 ? 'item' : 'items'} in bag ·
                    Protected digital reader unlocks upon payment
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close shopping bag"
                onClick={() => setCartDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {confirmedOrder ? (
                <div className="space-y-5">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>Order Confirmed &amp; Protected e-Books Unlocked</span>
                    </div>
                    <p className="text-xs text-emerald-900">
                      Order <strong className="font-mono">{confirmedOrder.orderNumber}</strong> ·
                      Licensed to <strong>{confirmedOrder.buyerName}</strong> (
                      <span className="font-mono">{confirmedOrder.buyerMobile}</span>)
                    </p>
                    <p className="text-xs text-emerald-800">
                      Payment Ref:{' '}
                      <span className="font-mono font-semibold">
                        {confirmedOrder.paymentReference}
                      </span>{' '}
                      · Net Paid:{' '}
                      <strong className="font-mono tabular-nums">
                        {formatInr(confirmedOrder.netPayableInr)}
                      </strong>
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-[#0B1F3A]">
                      Unlocked Books Ready to Read
                    </h3>
                    {confirmedOrder.items.map((item) => (
                      <div
                        key={item.bookId}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0B1F3A] truncate">
                            {item.bookTitle}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono tabular-nums">
                            Qty {item.quantity} · {formatInr(item.lineTotalInr)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openProtectedReader(item.bookId)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Read Protected e-Book
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedOrder(null);
                      setCartDrawerOpen(false);
                    }}
                    className="w-full rounded-lg border border-[#CBD5E1] px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Continue Browsing Books
                  </button>
                </div>
              ) : cartItems.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="h-10 w-10 text-[#94A3B8] mx-auto" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#0B1F3A]">Your Book Bag Is Empty</h3>
                  <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                    Click ADD or Buy It Now on any of Ashish Verma’s 16 practical e-books to begin
                    checkout.
                  </p>
                </div>
              ) : (
                <>
                  {/* Itemized Cart List */}
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden">
                    {cartItems.map(({ book, quantity }) => (
                      <div key={book.id} className="flex items-start gap-3.5 p-3.5 bg-white">
                        <div className="w-16 shrink-0">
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
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-[#0B1F3A] leading-snug">
                              {book.title}
                            </p>
                            <button
                              type="button"
                              aria-label={`Remove ${book.title}`}
                              onClick={() => removeFromCart(book.id)}
                              className="p-1 text-[#64748B] hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] px-2 py-0.5">
                              <button
                                type="button"
                                aria-label={`Decrease bag quantity for ${book.title}`}
                                onClick={() => updateCartQuantity(book.id, -1)}
                                className="p-0.5 text-[#0B1F3A] hover:text-[#EA580C] cursor-pointer"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="font-mono text-xs font-bold tabular-nums text-[#0B1F3A]">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase bag quantity for ${book.title}`}
                                onClick={() => updateCartQuantity(book.id, 1)}
                                className="p-0.5 text-[#0B1F3A] hover:text-[#EA580C] cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <div className="text-right font-mono tabular-nums">
                              <span className="text-sm font-bold text-[#0B1F3A]">
                                {formatInr(book.offerPriceInr * quantity)}
                              </span>
                              <span className="ml-1.5 text-[11px] text-[#64748B] line-through">
                                {formatInr(book.mrpInr * quantity)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Code Input */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <label
                      htmlFor="ebook-coupon-input"
                      className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]"
                    >
                      <Tag className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                      Promo Coupon Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="ebook-coupon-input"
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="EMPOWER10, STUDENT50, or CAREER15"
                        className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono uppercase text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                    {couponFeedback && (
                      <p
                        className={`text-xs font-medium ${
                          pricingSummary.couponEval.valid
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {couponFeedback}
                      </p>
                    )}
                  </div>

                  {/* Order Summary with Savings */}
                  <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-2 text-xs">
                    <h3 className="text-sm font-bold text-[#0B1F3A] pb-1 border-b border-[#E2E8F0]">
                      Order Summary
                    </h3>
                    <div className="flex justify-between text-[#475569]">
                      <span>Total MRP ({totalBagQuantity} items)</span>
                      <span className="font-mono tabular-nums">
                        {formatInr(pricingSummary.totalMrpInr)}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Storefront Offer Savings</span>
                      <span className="font-mono tabular-nums">
                        − {formatInr(pricingSummary.catalogueSavingsInr)}
                      </span>
                    </div>
                    {pricingSummary.couponDiscountInr > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Coupon ({appliedCouponCode})</span>
                        <span className="font-mono tabular-nums">
                          − {formatInr(pricingSummary.couponDiscountInr)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline border-t border-[#E2E8F0] pt-2.5 text-sm font-bold text-[#0B1F3A]">
                      <span>Net Payable</span>
                      <span
                        data-testid="cart-net-payable"
                        className="font-mono text-lg tabular-nums text-[#0B1F3A]"
                      >
                        {formatInr(pricingSummary.netPayableInr)}
                      </span>
                    </div>
                    {pricingSummary.totalSavingsInr > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Total Savings on this order: {formatInr(pricingSummary.totalSavingsInr)}
                      </p>
                    )}
                  </div>

                  {/* Buyer Details & Payment Completion Form */}
                  <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
                    <h3 className="text-sm font-bold text-[#0B1F3A]">
                      Buyer Details &amp; Digital Unlock License
                    </h3>
                    {checkoutError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                      >
                        {checkoutError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="checkout-buyer-name"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Buyer Full Name *
                      </label>
                      <input
                        id="checkout-buyer-name"
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="e.g., Ananya Tiwari"
                        className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="checkout-buyer-mobile"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Mobile Number (+91) *
                        </label>
                        <div className="mt-1 flex rounded-lg border border-[#CBD5E1] overflow-hidden focus-within:border-[#174A85]">
                          <span className="bg-[#F1F5F9] px-2.5 py-2 text-xs font-mono font-bold text-[#334155] border-r border-[#CBD5E1]">
                            +91
                          </span>
                          <input
                            id="checkout-buyer-mobile"
                            type="tel"
                            required
                            maxLength={10}
                            value={buyerMobile}
                            onChange={(e) =>
                              setBuyerMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                            }
                            placeholder="9876543210"
                            className="w-full px-2.5 py-2 text-sm font-mono text-[#0B1F3A] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-buyer-email"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Email Address *
                        </label>
                        <input
                          id="checkout-buyer-email"
                          type="email"
                          required
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="student@example.com"
                          className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-semibold text-[#334155]">
                        Payment Method
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('UPI_QR')}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold text-left cursor-pointer ${
                            paymentMethod === 'UPI_QR'
                              ? 'border-[#174A85] bg-[#F0F7FF] text-[#0B1F3A]'
                              : 'border-[#CBD5E1] bg-white text-[#475569]'
                          }`}
                        >
                          UPI / Bank QR Instant
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('RAZORPAY_ONLINE')}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold text-left cursor-pointer ${
                            paymentMethod === 'RAZORPAY_ONLINE'
                              ? 'border-[#174A85] bg-[#F0F7FF] text-[#0B1F3A]'
                              : 'border-[#CBD5E1] bg-white text-[#475569]'
                          }`}
                        >
                          Card / NetBanking
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-payment-ref"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        UPI UTR / Payment Reference (Optional in Preview)
                      </label>
                      <input
                        id="checkout-payment-ref"
                        type="text"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g., UTR4029182736"
                        className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      Upon completion, your purchased titles unlock immediately in the protected
                      view-only reader with a light, comfortable buyer watermark.
                    </p>

                    <button
                      type="submit"
                      data-testid="complete-ebook-checkout-btn"
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F97316] px-5 py-3 text-sm font-bold text-white hover:bg-[#EA580C] transition-colors cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      Pay {formatInr(pricingSummary.netPayableInr)} &amp; Unlock e-Books
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PROTECTED E-BOOK READER MODAL (LIGHT NON-OBSTRUCTIVE WATERMARK)       */}
      {/* ===================================================================== */}
      {readerAccess && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Protected e-Book Reader — ${readerAccess.bookTitle}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 p-3 sm:p-6"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="relative flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-[#CBD5E1]">
            {/* Reader Top Bar */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-3.5 text-white">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#F6A45B] truncate">
                  Protected View-Only Reader · Order {readerAccess.orderNumber} · No Raw Download
                </p>
                <h2 className="text-base font-bold text-white truncate">
                  {readerAccess.bookTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close protected reader"
                onClick={() => setReaderAccess(null)}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              {/* Chapter Navigation */}
              <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#E2E8F0] bg-[#F8FAFC] p-4 overflow-y-auto space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] px-2 pb-1">
                  Unlocked Chapters ({readerAccess.chapters.length})
                </p>
                {readerAccess.chapters.map((chapter, idx) => {
                  const active = idx === activeChapterIndex;
                  return (
                    <button
                      key={chapter.chapterNumber}
                      type="button"
                      onClick={() => setActiveChapterIndex(idx)}
                      className={`w-full text-left rounded-lg px-3 py-2.5 text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B1F3A] text-white font-bold'
                          : 'bg-white border border-[#E2E8F0] text-[#0B1F3A] hover:border-[#174A85]'
                      }`}
                    >
                      <span
                        className={`font-mono mr-1.5 ${
                          active ? 'text-[#F6A45B]' : 'text-[#174A85]'
                        }`}
                      >
                        Ch. {chapter.chapterNumber}
                      </span>
                      <span>{chapter.title}</span>
                    </button>
                  );
                })}
              </aside>

              {/* Reading Canvas with Light, Comfortable, Non-Obstructive Buyer Watermark */}
              <div
                className="relative md:col-span-8 overflow-y-auto p-6 sm:p-10 bg-white select-none"
                onCopy={(e) => e.preventDefault()}
              >
                {/* Very subtle diagonal watermark kept light (opacity 0.055) for comfortable reading */}
                <div
                  aria-hidden="true"
                  data-testid="reader-light-watermark"
                  className="pointer-events-none fixed md:absolute inset-0 flex flex-col items-center justify-center gap-24 overflow-hidden opacity-[0.055] -rotate-24"
                >
                  <p className="text-lg sm:text-xl font-bold tracking-wider text-[#0B1F3A] whitespace-nowrap">
                    {readerAccess.buyerName} · {readerAccess.buyerMobile} ·{' '}
                    {readerAccess.orderNumber}
                  </p>
                  <p className="text-lg sm:text-xl font-bold tracking-wider text-[#0B1F3A] whitespace-nowrap">
                    Empower Educare Licensed Reader · {readerAccess.buyerName}
                  </p>
                </div>

                {readerAccess.chapters[activeChapterIndex] && (
                  <article className="relative z-10 max-w-[68ch] space-y-5">
                    <div className="space-y-1.5 border-b border-[#E2E8F0] pb-4">
                      <p className="font-mono text-xs font-semibold text-[#EA580C]">
                        Chapter {readerAccess.chapters[activeChapterIndex]!.chapterNumber} of{' '}
                        {readerAccess.chapters.length}
                      </p>
                      <h3 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                        {readerAccess.chapters[activeChapterIndex]!.title}
                      </h3>
                      <p className="text-sm text-[#64748B]">
                        {readerAccess.chapters[activeChapterIndex]!.summary}
                      </p>
                    </div>

                    <div className="space-y-4 text-[15px] sm:text-base text-[#1E293B] leading-[1.75]">
                      {readerAccess.chapters[activeChapterIndex]!.paragraphs.map((p) => (
                        <p key={p}>{p}</p>
                      ))}
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
                      <p className="text-xs font-bold text-[#174A85]">Key Chapter Takeaway</p>
                      <p className="text-sm text-[#334155]">
                        {readerAccess.chapters[activeChapterIndex]!.keyTakeaway}
                      </p>
                    </div>
                  </article>
                )}
              </div>
            </div>

            {/* Quiet Non-Obstructive License Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-[#64748B]">
              <span>
                Licensed to <strong className="text-[#0B1F3A]">{readerAccess.buyerName}</strong> (
                <span className="font-mono">{readerAccess.buyerMobile}</span>) · Order{' '}
                <span className="font-mono">{readerAccess.orderNumber}</span>
              </span>
              <span>Empower Educare Publications · View-Only Protected Edition</span>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* AUTHORIZED PARTNER / ADMIN COVER & WHITE-LABEL (.DOCX) MODAL          */}
      {/* ===================================================================== */}
      {partnerModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Partner and Admin White-Label Book Manager"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-[#CBD5E1]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#F6A45B]" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-white">
                    Authorized Partner &amp; Admin Catalog Manager
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Manage normalized cover artwork URLs and restricted white-label .docx templates
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close partner catalog manager"
                onClick={() => setPartnerModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {!authorizedPartnerCode ? (
                <form onSubmit={handleUnlockPartnerTools} className="space-y-4">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#475569] leading-relaxed">
                    White-label <strong className="text-[#0B1F3A]">.docx</strong> book templates and
                    catalog cover updates are strictly restricted to authorized Franchisee Partners
                    and Empower Educare Administrators. Raw Google Drive links are never exposed on
                    public storefront views.
                  </div>
                  {partnerAuthError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                    >
                      {partnerAuthError}
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="partner-auth-code"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Authorized Partner or Admin Code *
                    </label>
                    <input
                      id="partner-auth-code"
                      type="text"
                      required
                      value={partnerCodeInput}
                      onChange={(e) => setPartnerCodeInput(e.target.value)}
                      placeholder="Enter authorized center code (e.g., EE-PTR-VNS-01)"
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono uppercase text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Verify Partner / Admin Access
                  </button>
                </form>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
                    <span>
                      Authorized Session:{' '}
                      <strong className="font-mono">{authorizedPartnerCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthorizedPartnerCode(null);
                        setPartnerBooks([]);
                        setPartnerCodeInput('');
                      }}
                      className="font-semibold text-[#0B1F3A] underline cursor-pointer"
                    >
                      Lock Session
                    </button>
                  </div>

                  {partnerActionNotice && (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
                    >
                      {partnerActionNotice}
                    </div>
                  )}
                  {partnerActionError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                    >
                      {partnerActionError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="partner-manage-book"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Select Authored Book (16 Titles)
                    </label>
                    <select
                      id="partner-manage-book"
                      value={selectedManageBookId}
                      onChange={(e) => handleSelectManagedBook(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    >
                      {partnerBooks.map((b) => (
                        <option key={b.id} value={b.id}>
                          #{b.number} — {b.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Cover Image URL (with Google Drive Normalization) */}
                  <form
                    onSubmit={handleSaveCoverUrl}
                    className="rounded-xl border border-[#E2E8F0] p-4 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-[#0B1F3A]">
                      Book Cover Artwork URL (Supports Google Drive Share Links)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Paste an HTTPS image URL or single-file Google Drive link (
                      <span className="font-mono">drive.google.com/file/d/.../view</span>) to
                      auto-normalize. Leave blank to use the official editorial hardcover artwork.
                    </p>
                    <input
                      type="text"
                      aria-label="Book Cover Image URL"
                      value={coverUrlDraft}
                      onChange={(e) => setCoverUrlDraft(e.target.value)}
                      placeholder="https://drive.google.com/file/d/<FILE_ID>/view or https://..."
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer"
                    >
                      Save Normalized Cover URL
                    </button>
                  </form>

                  {/* Restricted White-Label .docx Template Attachment */}
                  <form
                    onSubmit={handleSavePartnerDocx}
                    className="rounded-xl border border-[#E2E8F0] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0B1F3A] inline-flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                        Partner White-Label .docx Template
                      </h3>
                      {selectedManagedBook?.partnerDocxTemplate && (
                        <span className="font-mono text-[11px] font-semibold text-emerald-700">
                          Attached: {selectedManagedBook.partnerDocxTemplate.fileName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Attach an internal controlled <span className="font-mono">.docx</span>{' '}
                      template filename for authorized franchisee co-branding. Raw external URLs
                      and Drive links are blocked.
                    </p>
                    <input
                      type="text"
                      aria-label="Partner White-Label DOCX Template Filename"
                      value={docxFileNameDraft}
                      onChange={(e) => setDocxFileNameDraft(e.target.value)}
                      placeholder="e.g., Career_Yatra_Partner_WhiteLabel.docx"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="White-Label Template Notes"
                      value={docxNotesDraft}
                      onChange={(e) => setDocxNotesDraft(e.target.value)}
                      placeholder="Optional co-branding print margin / header note"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                    >
                      Attach White-Label .docx Template
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
