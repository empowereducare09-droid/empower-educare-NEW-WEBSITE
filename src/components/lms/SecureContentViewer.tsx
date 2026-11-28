import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  HardDrive,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LmsDrmContentTokenDto, LmsLicenseTier } from '../../admin/types';
import { formatDateTime } from '../../admin/utils/formatDateTime';
import { exportStructuredDocumentPdf } from '../../utils/pdfExport';

export interface SecureContentViewerProps {
  readonly drmPayload: LmsDrmContentTokenDto | null;
  readonly loading?: boolean;
  readonly error?: { readonly code: string; readonly message: string } | null;
  readonly materialTitle: string;
  readonly materialCode: string;
  readonly openedFromOfflineVault?: boolean;
  readonly savingToVault?: boolean;
  readonly savedInVault?: boolean;
  readonly onSaveToOfflineVault?: () => void;
  readonly adminPreviewMode?: boolean;
  readonly onAdminPreviewTierChange?: (tier: LmsLicenseTier) => void;
  readonly onClose: () => void;
}

function getLiveIstTimestamp(): string {
  return formatDateTime(new Date().toISOString());
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function SecureContentViewer({
  drmPayload,
  loading = false,
  error = null,
  materialTitle,
  materialCode,
  openedFromOfflineVault = false,
  savingToVault = false,
  savedInVault = false,
  onSaveToOfflineVault,
  adminPreviewMode = false,
  onAdminPreviewTierChange,
  onClose,
}: SecureContentViewerProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [liveIst, setLiveIst] = useState<string>(() => getLiveIstTimestamp());
  const [guardNotice, setGuardNotice] = useState<string | null>(null);
  const [readerMode, setReaderMode] = useState<'canvas' | 'drive_preview'>(
    'canvas'
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const policy = drmPayload?.licensePolicy ?? null;
  const watermark = drmPayload?.watermark ?? null;
  const doc = drmPayload?.protectedDocument ?? null;
  const verifiedDrivePreviewUrl = useMemo(() => {
    const raw = doc?.googleDrivePreviewUrl?.trim();
    if (!raw) return null;
    return /^https:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+\/preview$/i.test(
      raw
    )
      ? raw
      : null;
  }, [doc?.googleDrivePreviewUrl]);

  const isPartnerTier = policy?.licenseTier === 'FRANCHISEE_PARTNER';
  const canAuthorizedPrint = Boolean(
    isPartnerTier && policy?.allowAuthorizedPrint
  );
  const canOfflineVault = Boolean(
    policy?.allowOfflineVault && !openedFromOfflineVault && onSaveToOfflineVault
  );

  const pages = doc?.pages ?? [];
  const activePage = pages[pageIndex] ?? pages[0] ?? null;

  useEffect(() => {
    setPageIndex(0);
    setReaderMode('canvas');
  }, [drmPayload?.protectedDocument.materialId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveIst(getLiveIstTimestamp());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Anti-copy keyboard shortcut interception
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const lower = event.key.toLowerCase();

      if (lower === 's' || lower === 'c' || lower === 'u' || lower === 'a') {
        event.preventDefault();
        setGuardNotice(
          'Protected Read-Only Mode: Saving, copying, and source export are disabled.'
        );
        return;
      }
      if (lower === 'p' && !canAuthorizedPrint) {
        event.preventDefault();
        setGuardNotice(
          'Printing is disabled for Student/Individual Zero-Forward licenses.'
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canAuthorizedPrint, onClose]);

  const watermarkLines = useMemo(() => {
    if (!watermark) {
      return {
        primary: `Empower Educare Protected Copy • ${materialCode}`,
        secondary: `${liveIst} • Read-Only Licensed Copy — Do Not Forward`,
      };
    }
    if (watermark.licenseTier === 'FRANCHISEE_PARTNER') {
      return {
        primary: `${watermark.partnerInstituteName ?? 'Authorized Training Partner'} • ${watermark.holderId} • ${watermark.licensedTerritory ?? 'Licensed Territory'}`,
        secondary: `${liveIst} • Authorized Partner License — Traceable`,
      };
    }
    return {
      primary: `${watermark.holderName} • ${watermark.maskedMobile} • ${watermark.holderId}`,
      secondary: `${liveIst} • Read-Only Licensed Copy — Do Not Forward`,
    };
  }, [watermark, liveIst, materialCode]);

  // Render anti-copy canvas page with baked-in diagonal forensic watermark
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activePage || !doc) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const width = 820;
    const height = 430;
    canvas.width = width;
    canvas.height = height;

    // Background sheet
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Top institutional accent bar
    ctx.fillStyle = isPartnerTier ? '#174A85' : '#0B1F3A';
    ctx.fillRect(0, 0, width, 44);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `EMPOWER EDUCARE • ${doc.materialCode} (${doc.versionLabel})`,
      24,
      27
    );
    ctx.fillStyle = '#F6A45B';
    ctx.font = 'bold 11px monospace';
    const rightBadge = isPartnerTier
      ? 'FRANCHISEE PARTNER LICENSE'
      : 'ZERO-FORWARD READ-ONLY VAULT';
    const badgeW = ctx.measureText(rightBadge).width;
    ctx.fillText(rightBadge, width - badgeW - 24, 27);

    // Page heading
    ctx.fillStyle = '#0B1F3A';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    let y = 84;
    for (const line of wrapCanvasText(ctx, activePage.heading, width - 56)) {
      ctx.fillText(line, 28, y);
      y += 24;
    }

    // Course / Module subheader
    ctx.fillStyle = '#475569';
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${doc.courseTitle}${doc.moduleTitle ? ` · ${doc.moduleTitle}` : ''}`,
      28,
      y + 4
    );
    y += 28;

    // Body sections
    ctx.fillStyle = '#1E293B';
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    for (const section of activePage.sections) {
      const wrapped = wrapCanvasText(ctx, section, width - 64);
      for (const line of wrapped) {
        if (y > 320) break;
        ctx.fillText(line, 28, y);
        y += 21;
      }
      y += 8;
    }

    // Key takeaway strip
    ctx.fillStyle = '#FFF7ED';
    ctx.fillRect(24, 340, width - 48, 52);
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 1;
    ctx.strokeRect(24, 340, width - 48, 52);
    ctx.fillStyle = '#9A3412';
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('KEY TAKEAWAY', 36, 358);
    ctx.fillStyle = '#431407';
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    const takeawayLines = wrapCanvasText(
      ctx,
      activePage.keyTakeaway,
      width - 76
    );
    ctx.fillText(takeawayLines[0] ?? '', 36, 377);

    // Footer bar
    ctx.fillStyle = '#64748B';
    ctx.font = '11px monospace';
    ctx.fillText(
      `Page ${activePage.pageNumber} of ${doc.totalPages} · © Empower Educare India Pvt. Ltd.`,
      28,
      414
    );

    // Repeating diagonal forensic watermark baked directly into canvas pixels
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-0.36);
    ctx.textAlign = 'center';
    for (let row = -240; row <= 240; row += 120) {
      for (let col = -340; col <= 340; col += 380) {
        ctx.fillStyle = isPartnerTier
          ? 'rgba(23, 74, 133, 0.14)'
          : 'rgba(11, 31, 58, 0.13)';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(watermarkLines.primary, col, row);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
        ctx.font = '11px monospace';
        ctx.fillText(watermarkLines.secondary, col, row + 18);
      }
    }
    ctx.restore();
  }, [activePage, doc, isPartnerTier, watermarkLines]);

  const handleAuthorizedPrint = () => {
    if (!canAuthorizedPrint) {
      setGuardNotice(
        'Printing is disabled for Student/Individual Zero-Forward licenses.'
      );
      return;
    }
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`View-Only Material Reader: ${materialTitle}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 p-3 sm:p-5 backdrop-blur-xs select-none"
      onContextMenu={(e) => {
        e.preventDefault();
        setGuardNotice('Right-click context menu is disabled in Protected Reader.');
      }}
      onCopy={(e) => {
        e.preventDefault();
        setGuardNotice('Copying text is disabled in Protected Reader.');
      }}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Top Protected Reader Header */}
        <div className="flex items-center justify-between gap-3 bg-[#0B1F3A] px-5 py-3.5 text-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{materialCode}</span>
              <span>·</span>
              <span>
                {isPartnerTier
                  ? 'Tier 2: Franchisee Partner License'
                  : 'Tier 1: Student Zero-Forward Vault'}
              </span>
              {openedFromOfflineVault && (
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 border border-emerald-400/30">
                  AES-GCM OFFLINE VAULT
                </span>
              )}
            </div>
            <h3 className="mt-0.5 truncate text-sm sm:text-base font-bold text-white">
              {materialTitle}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminPreviewMode && onAdminPreviewTierChange && policy && (
              <div
                className="hidden sm:flex items-center rounded-lg border border-white/20 bg-white/10 p-0.5 text-[11px]"
                role="group"
                aria-label="Preview watermark tier"
              >
                <button
                  type="button"
                  onClick={() => onAdminPreviewTierChange('STUDENT_INDIVIDUAL')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                    policy.licenseTier === 'STUDENT_INDIVIDUAL'
                      ? 'bg-[#F97316] text-white'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Student Tier
                </button>
                <button
                  type="button"
                  onClick={() => onAdminPreviewTierChange('FRANCHISEE_PARTNER')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                    policy.licenseTier === 'FRANCHISEE_PARTNER'
                      ? 'bg-[#174A85] text-white'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Partner Tier
                </button>
              </div>
            )}

            {canAuthorizedPrint && (
              <>
                <button
                  type="button"
                  onClick={handleAuthorizedPrint}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5AA0] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Authorized Partner Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!doc || !watermark) return;
                    void exportStructuredDocumentPdf({
                      fileName: `EmpowerEducare_Partner_${materialCode}.pdf`,
                      documentType: `Authorized Partner Copy — ${watermark.partnerInstituteName ?? 'Franchisee Partner'}`,
                      title: materialTitle,
                      subtitle: `Forensic Watermark: ${watermarkLines.primary} | ${watermarkLines.secondary}`,
                      sections: doc.pages.map((p) => ({
                        heading: `Page ${p.pageNumber}: ${p.heading}`,
                        lines: [
                          ...p.sections,
                          ...(p.keyTakeaway
                            ? [`Key Takeaway: ${p.keyTakeaway}`]
                            : []),
                        ],
                      })),
                      footerNote: `Co-Branded Partner Copy (${watermark.partnerInstituteName ?? 'Authorized Partner'}) · ${watermarkLines.secondary}`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save PDF</span>
                </button>
              </>
            )}

            {canOfflineVault && (
              <button
                type="button"
                disabled={savingToVault}
                onClick={onSaveToOfflineVault}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                  savedInVault
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-[#F97316] text-white hover:bg-[#EA580C]'
                }`}
              >
                {savedInVault ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <HardDrive className="h-3.5 w-3.5" />
                )}
                <span>
                  {savingToVault
                    ? 'Encrypting…'
                    : savedInVault
                      ? 'Saved in Offline Vault'
                      : 'Save to Offline Vault'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close material reader"
              className="rounded-lg border border-white/20 p-1.5 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Protection Policy & Watermark Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs ${
            isPartnerTier
              ? 'border-blue-200 bg-blue-50 text-[#0B1F3A]'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {isPartnerTier ? (
              <Building2
                className="h-4 w-4 text-[#174A85] shrink-0"
                aria-hidden="true"
              />
            ) : (
              <ShieldCheck
                className="h-4 w-4 text-amber-700 shrink-0"
                aria-hidden="true"
              />
            )}
            <span>
              {isPartnerTier
                ? `Co-Branded Partner Copy (${watermark?.partnerInstituteName ?? 'Authorized Partner'}) — ${canAuthorizedPrint ? 'Controlled watermarked print permitted.' : 'Print disabled by policy.'}`
                : 'Protected View-Only Study Material — Download, print, copy, and public sharing are disabled.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            {policy && (
              <span className="inline-flex items-center gap-1 rounded border border-current/20 bg-white/70 px-2 py-0.5 font-semibold">
                <Smartphone className="h-3 w-3" />
                {policy.activeDeviceCount}/{policy.maxDevices} Devices
              </span>
            )}
            <span className="opacity-85">{liveIst}</span>
          </div>
        </div>

        {guardNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-5 py-2 text-xs font-semibold text-red-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{guardNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setGuardNotice(null)}
              className="text-[11px] underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Protected Reader Viewport */}
        <div className="flex-1 overflow-y-auto bg-[#F1F5F9] p-4 sm:p-6">
          {loading ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-xl border border-[#CBD5E1] bg-white p-8 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#E2E8F0] border-t-[#174A85]" />
              <p className="text-sm font-semibold text-[#0B1F3A]">
                Issuing Signed DRM Access Token & Forensic Watermark…
              </p>
              <p className="text-xs text-[#64748B]">
                Verifying active enrolment, device binding slot, and encryption wrapping metadata.
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center space-y-2.5">
              <ShieldAlert className="mx-auto h-9 w-9 text-red-600" />
              <p className="text-base font-bold text-red-900">
                {error.code === 'DEVICE_LIMIT_EXCEEDED'
                  ? 'Registered Device Limit Reached (2 / 2 Devices)'
                  : error.code === 'ACCESS_EXPIRED'
                    ? 'Course Study-Material Access Expired'
                    : 'Protected Content Access Blocked'}
              </p>
              <p className="mx-auto max-w-lg text-xs text-red-800 leading-relaxed">
                {error.message}
              </p>
            </div>
          ) : drmPayload && activePage ? (
            <div className="space-y-4">
              {/* Version Notes & Controlled Delivery Metadata Strip */}
              {(doc?.versionNotes ||
                verifiedDrivePreviewUrl ||
                doc?.accessValidUntil) && (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#174A85]">
                        Version {doc?.versionLabel}
                      </span>
                      {verifiedDrivePreviewUrl && (
                        <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#174A85]">
                          Controlled Google Drive Single-File View-Only
                        </span>
                      )}
                      {doc?.accessValidUntil && (
                        <span className="text-[11px] text-[#64748B]">
                          Access valid till{' '}
                          <strong className="font-mono text-[#0B1F3A]">
                            {doc.accessValidUntil.slice(0, 10)}
                          </strong>
                        </span>
                      )}
                    </div>
                    {doc?.versionNotes && (
                      <p className="text-xs text-[#475569]">
                        <strong className="text-[#0B1F3A]">Update Note: </strong>
                        {doc.versionNotes}
                      </p>
                    )}
                    <p className="text-[11px] text-[#64748B]">
                      Controlled single-file presentation — master folder links
                      and direct downloads are hidden. Watermarks and view
                      controls support academic integrity (not unbreakable DRM).
                    </p>
                  </div>

                  {verifiedDrivePreviewUrl && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReaderMode('canvas')}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          readerMode === 'canvas'
                            ? 'bg-[#0B1F3A] text-white'
                            : 'border border-[#CBD5E1] bg-white text-[#334155]'
                        }`}
                      >
                        Watermarked Sheet
                      </button>
                      <button
                        type="button"
                        onClick={() => setReaderMode('drive_preview')}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          readerMode === 'drive_preview'
                            ? 'bg-[#174A85] text-white'
                            : 'border border-[#CBD5E1] bg-white text-[#334155]'
                        }`}
                      >
                        Drive /preview Frame
                      </button>
                    </div>
                  )}
                </div>
              )}

              {readerMode === 'drive_preview' && verifiedDrivePreviewUrl ? (
                <div
                  data-testid="controlled-drive-preview-surface"
                  className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#475569]">
                    <span className="font-semibold text-[#0B1F3A]">
                      Sandboxed Google Drive View-Only Preview (Single File)
                    </span>
                    <span className="font-mono text-[#174A85]">
                      {watermarkLines.primary}
                    </span>
                  </div>
                  <iframe
                    src={verifiedDrivePreviewUrl}
                    title={`Controlled Drive Preview: ${materialTitle}`}
                    className="h-[460px] w-full border-0"
                    sandbox="allow-scripts allow-same-origin"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
              /* Protected Anti-Copy Canvas + Dynamic Forensic Watermark Overlay */
              <div
                data-testid="secure-content-surface"
                className="relative overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-sm"
              >
                {/* HTML5 Canvas Surface (Pixels include baked watermark) */}
                <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <canvas
                    ref={canvasRef}
                    aria-label={`Protected Canvas Page ${activePage.pageNumber}: ${activePage.heading}`}
                    className="mx-auto block w-full max-w-[820px] rounded-lg border border-[#E2E8F0] bg-white shadow-xs pointer-events-none"
                  />
                </div>

                {/* Accessible Non-Selectable Structured Reading Sheet with Repeating Diagonal Watermark */}
                <div className="relative overflow-hidden p-5 sm:p-7">
                  {/* Dynamic Forensic Watermark Overlay */}
                  <div
                    aria-hidden="true"
                    data-testid="forensic-watermark-overlay"
                    className="pointer-events-none absolute inset-0 z-10 grid grid-cols-2 gap-8 overflow-hidden opacity-20"
                  >
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col items-center justify-center -rotate-18 text-center font-mono"
                      >
                        <span className="text-[11px] font-bold text-[#0B1F3A]">
                          {watermarkLines.primary}
                        </span>
                        <span className="text-[10px] font-semibold text-[#F97316]">
                          {watermarkLines.secondary}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="relative z-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                      <h4 className="text-base font-bold text-[#0B1F3A]">
                        {activePage.heading}
                      </h4>
                      <span className="rounded bg-[#F1F5F9] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#174A85]">
                        Page {activePage.pageNumber} / {doc?.totalPages ?? 1}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs sm:text-sm leading-relaxed text-[#334155]">
                      {activePage.sections.map((sec, idx) => (
                        <p key={idx}>{sec}</p>
                      ))}
                    </div>

                    <div className="rounded-lg border border-orange-200 bg-orange-50/70 p-3 text-xs text-orange-950">
                      <span className="font-bold uppercase tracking-wider text-[#EA580C]">
                        Key Takeaway:{' '}
                      </span>
                      <span>{activePage.keyTakeaway}</span>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* Pagination & Concealed Stream Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pageIndex <= 0}
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-3 py-1.5 font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev Page
                  </button>
                  <span className="font-mono text-[#475569]">
                    Page {pageIndex + 1} of {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={pageIndex >= pages.length - 1}
                    onClick={() =>
                      setPageIndex((p) => Math.min(pages.length - 1, p + 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#174A85] px-3 py-1.5 font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-40 cursor-pointer"
                  >
                    Next Page
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#64748B]">
                  <span>Stream: {drmPayload.streamRef}</span>
                  <span>·</span>
                  <span>
                    {drmPayload.vaultWrapping.algorithm}-
                    {drmPayload.vaultWrapping.keyLengthBits}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
