/**
 * Official Institutional Certificate & Marksheet Visual Brand Elements
 * Empower Educare India Pvt. Ltd. (Since 2003 · Nichibagh, Varanasi)
 *
 * Includes:
 *  - Authentic institutional accreditation & registration badge strip:
 *    ISO 9001:2015, IAF, MCA, MSME (strictly excludes any third-party skill council badges).
 *  - Crisp vector calligraphic signature block for Ashish Verma (Founder & Director),
 *    with optional custom signature image URL support.
 *  - Official scalloped institutional gold-and-navy medallion seal SVG.
 */

import React from 'react';

export interface InstitutionalAccreditationBadge {
  readonly id: 'ISO' | 'IAF' | 'MCA' | 'MSME';
  readonly code: string;
  readonly subtitle: string;
  readonly detail: string;
}

export const INSTITUTIONAL_ACCREDITATION_BADGES: readonly InstitutionalAccreditationBadge[] = [
  {
    id: 'ISO',
    code: 'ISO 9001:2015',
    subtitle: 'QUALITY CERTIFIED',
    detail: 'Quality Management System',
  },
  {
    id: 'IAF',
    code: 'IAF',
    subtitle: 'ACCREDITED BODY',
    detail: 'International Accreditation Forum',
  },
  {
    id: 'MCA',
    code: 'MCA',
    subtitle: 'GOVT. OF INDIA REG.',
    detail: 'Ministry of Corporate Affairs',
  },
  {
    id: 'MSME',
    code: 'MSME',
    subtitle: 'UDYAM REGISTERED',
    detail: 'Micro, Small & Medium Enterprise',
  },
] as const;

export const FOUNDER_SIGNATORY_META = {
  name: 'Ashish Verma',
  title: 'Founder & Director',
  organization: 'Empower Educare India Pvt. Ltd.',
  heritage: 'Since 2003 · Nichibagh, Varanasi',
} as const;

interface InstitutionalAuthorityBadgesProps {
  compact?: boolean;
  className?: string;
}

/**
 * Refined formal accreditation crest bar (ISO 9001:2015 · IAF · MCA · MSME).
 * Designed like authentic engraved university/corporate diploma seals.
 */
export const InstitutionalAuthorityBadges: React.FC<InstitutionalAuthorityBadgesProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <div
      data-testid="institutional-authority-badges"
      className={`grid grid-cols-2 sm:grid-cols-4 gap-2 ${className}`}
      aria-label="Institutional Accreditations and Registrations"
    >
      {INSTITUTIONAL_ACCREDITATION_BADGES.map((badge) => (
        <div
          key={badge.id}
          className={`flex items-center gap-2 rounded border border-[#C69C47]/45 bg-[#FCF9F2] ${
            compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
          }`}
        >
          {/* Crisp Monogrammed SVG Crest */}
          <svg
            viewBox="0 0 36 36"
            className={`${compact ? 'h-7 w-7' : 'h-8 w-8'} shrink-0`}
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="16.5"
              fill="#0B1F3A"
              stroke="#C69C47"
              strokeWidth="1.5"
            />
            <circle
              cx="18"
              cy="18"
              r="13.2"
              fill="none"
              stroke="#E6C983"
              strokeWidth="0.7"
              strokeDasharray="1.8 1.4"
            />
            {badge.id === 'ISO' && (
              <>
                <text
                  x="18"
                  y="16.5"
                  textAnchor="middle"
                  fill="#F7E7BE"
                  fontSize="7.2"
                  fontWeight="800"
                  fontFamily="Georgia, serif"
                >
                  ISO
                </text>
                <text
                  x="18"
                  y="23.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="5.4"
                  fontWeight="700"
                  fontFamily="sans-serif"
                >
                  9001
                </text>
              </>
            )}
            {badge.id === 'IAF' && (
              <>
                <ellipse
                  cx="18"
                  cy="18"
                  rx="8.5"
                  ry="8.5"
                  fill="none"
                  stroke="#C69C47"
                  strokeWidth="0.8"
                />
                <ellipse
                  cx="18"
                  cy="18"
                  rx="4"
                  ry="8.5"
                  fill="none"
                  stroke="#C69C47"
                  strokeWidth="0.6"
                />
                <text
                  x="18"
                  y="20.6"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="7.5"
                  fontWeight="800"
                  fontFamily="Georgia, serif"
                >
                  IAF
                </text>
              </>
            )}
            {badge.id === 'MCA' && (
              <>
                <path
                  d="M11 23h14M13 21v-6M18 21v-6M23 21v-6M11 14.5L18 10.5l7 4"
                  fill="none"
                  stroke="#E6C983"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="18"
                  y="28.5"
                  textAnchor="middle"
                  fill="#F7E7BE"
                  fontSize="4.6"
                  fontWeight="700"
                  fontFamily="sans-serif"
                >
                  MCA
                </text>
              </>
            )}
            {badge.id === 'MSME' && (
              <>
                <text
                  x="18"
                  y="19.8"
                  textAnchor="middle"
                  fill="#F7E7BE"
                  fontSize="6.4"
                  fontWeight="800"
                  fontFamily="sans-serif"
                >
                  MSME
                </text>
                <line
                  x1="10.5"
                  y1="23"
                  x2="25.5"
                  y2="23"
                  stroke="#C69C47"
                  strokeWidth="1"
                />
              </>
            )}
          </svg>
          <div className="min-w-0 leading-tight">
            <p
              className={`${
                compact ? 'text-[10px]' : 'text-[11px]'
              } font-extrabold tracking-wide text-[#0B1F3A] truncate`}
            >
              {badge.code}
            </p>
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-[#8C6823] truncate">
              {badge.subtitle}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};

interface FounderSignatureMarkProps {
  customSignatureUrl?: string | null;
  compact?: boolean;
  align?: 'left' | 'center' | 'right';
}

/**
 * Calligraphic Founder & Director signature block for Ashish Verma.
 * Supports an optional custom signature image URL while defaulting to
 * a crisp high-resolution vector SVG signature.
 */
export const FounderSignatureMark: React.FC<FounderSignatureMarkProps> = ({
  customSignatureUrl,
  compact = false,
  align = 'center',
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  const alignClass =
    align === 'left'
      ? 'items-start text-left'
      : align === 'right'
        ? 'items-end text-right'
        : 'items-center text-center';

  return (
    <div
      data-testid="founder-signature-block"
      className={`flex flex-col ${alignClass}`}
    >
      <div
        className={`${
          compact ? 'h-10 w-36' : 'h-12 w-44'
        } flex items-end justify-center`}
      >
        {customSignatureUrl && !imgFailed ? (
          <img
            src={customSignatureUrl}
            alt="Signature of Ashish Verma, Founder & Director"
            onError={() => setImgFailed(true)}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <svg
            viewBox="0 0 240 68"
            className="h-full w-full"
            role="img"
            aria-label="Signature of Ashish Verma, Founder & Director"
          >
            {/* Calligraphic "Ashish Verma" fountain-pen ink stroke */}
            <path
              d="M18 49 C26 24, 34 11, 41 11 C46 11, 47 36, 49 48 M24 37 C34 35, 44 33, 55 32 C61 31, 63 27, 58 27 C52 27, 50 38, 57 38 C64 38, 70 22, 74 14 C75 12, 71 39, 73 43 C74 37, 81 30, 86 32 C90 34, 87 43, 93 42 C98 41, 102 32, 105 32 C108 32, 106 41, 111 41 C116 41, 121 29, 124 28 C127 27, 123 41, 130 40"
              fill="none"
              stroke="#0B2A5B"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M142 20 C147 36, 151 48, 155 48 C160 48, 168 23, 175 16 M168 37 C173 36, 179 32, 178 29 C177 27, 171 33, 174 39 C177 43, 185 35, 189 32 C192 31, 191 40, 195 39 C199 38, 203 31, 207 32 C210 33, 209 39, 213 38 C217 37, 222 31, 227 33"
              fill="none"
              stroke="#0B2A5B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Refined signature flourish underline */}
            <path
              d="M28 56 C76 50, 156 49, 224 53"
              fill="none"
              stroke="#174A85"
              strokeWidth="1.25"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* Signature i-dot */}
            <circle cx="105" cy="22" r="1.5" fill="#0B2A5B" />
          </svg>
        )}
      </div>
      <div className="mt-1 w-44 border-t border-[#0B1F3A]/60 pt-1">
        <p className="font-serif text-xs font-bold tracking-wide text-[#0B1F3A]">
          {FOUNDER_SIGNATORY_META.name}
        </p>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#174A85]">
          {FOUNDER_SIGNATORY_META.title}
        </p>
        <p className="text-[9px] text-[#475569]">
          {FOUNDER_SIGNATORY_META.organization}
        </p>
      </div>
    </div>
  );
};

interface InstitutionalEmblemSealProps {
  size?: number;
  label?: string;
}

/**
 * Official Gold & Navy Scalloped Seal for Empower Educare India Pvt. Ltd. (Since 2003)
 */
export const InstitutionalEmblemSeal: React.FC<InstitutionalEmblemSealProps> = ({
  size = 76,
  label = 'VERIFIED SEAL',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-label="Empower Educare India Pvt. Ltd. Official Seal"
      className="shrink-0"
    >
      {/* Outer gold scalloped ring */}
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="#FCF6E6"
        stroke="#B88930"
        strokeWidth="2.5"
        strokeDasharray="4 2"
      />
      <circle
        cx="50"
        cy="50"
        r="41"
        fill="#0B1F3A"
        stroke="#D4AF37"
        strokeWidth="1.8"
      />
      <circle
        cx="50"
        cy="50"
        r="34"
        fill="none"
        stroke="#E6C983"
        strokeWidth="0.9"
      />
      <text
        x="50"
        y="31"
        textAnchor="middle"
        fill="#E6C983"
        fontSize="6.5"
        fontWeight="700"
        letterSpacing="1.1"
        fontFamily="sans-serif"
      >
        EMPOWER EDUCARE
      </text>
      <text
        x="50"
        y="48"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11.5"
        fontWeight="800"
        fontFamily="Georgia, serif"
      >
        SINCE 2003
      </text>
      <line x1="26" y1="54" x2="74" y2="54" stroke="#C69C47" strokeWidth="0.9" />
      <text
        x="50"
        y="64"
        textAnchor="middle"
        fill="#F7E7BE"
        fontSize="5.8"
        fontWeight="700"
        letterSpacing="0.8"
        fontFamily="sans-serif"
      >
        {label}
      </text>
      <text
        x="50"
        y="74"
        textAnchor="middle"
        fill="#CBD5E1"
        fontSize="5.4"
        fontWeight="600"
        fontFamily="sans-serif"
      >
        VARANASI · INDIA
      </text>
    </svg>
  );
};
