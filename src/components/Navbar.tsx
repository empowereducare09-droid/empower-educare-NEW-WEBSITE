import {
  Briefcase,
  Building2,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  KeyRound,
  Menu,
  ShieldCheck,
  Smartphone,
  UserCog,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface NavbarProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export const PRIMARY_NAV_LINKS = [
  { label: 'Home', path: '/' },
  { label: 'About', path: '/about' },
  { label: 'Founder', path: '/founder' },
  { label: 'Courses', path: '/courses' },
  { label: 'Our e-Books', path: '/our-books' },
  { label: 'Franchisee Partner', path: '/partners' },
] as const;

export const LOGIN_MENU_ITEMS = [
  {
    label: 'Admin Login',
    path: '/admin-login',
    description: 'Master Admin & Institute Staff Console',
    icon: UserCog,
  },
  {
    label: 'Student Login',
    path: '/student-login',
    description: 'Student LMS, Exams, Certificates & Receipts',
    icon: GraduationCap,
  },
  {
    label: 'Franchisee Partner Login',
    path: '/partner-login',
    description: 'Authorized Study Center & B2B Portal',
    icon: Building2,
  },
] as const;

export const SERVICES_MENU_ITEMS = [
  {
    label: 'Verify Certificate',
    path: '/verify',
    description: 'Instant QR & Certificate Number Authenticity Check',
    icon: ShieldCheck,
  },
  {
    label: 'Free Online Tests',
    path: '/free-tests',
    description: 'Practice TallyPrime, GST, Excel & CCC Quizzes',
    icon: ClipboardCheck,
  },
  {
    label: 'Pay Fees Online',
    path: '/pay-now',
    description: 'Official UPI / Online Fee Desk & Digital Receipts',
    icon: CreditCard,
  },
  {
    label: 'Jobs & Placements',
    path: '/jobs',
    description: 'Offline Students Career & Placement Support',
    icon: Briefcase,
  },
] as const;

const MOBILE_EXTRA_LINKS = [
  { label: 'Android App', path: '/#android-app' },
  { label: 'Unified Digital Ecosystem', path: '/ecosystem' },
  { label: 'Updates & Notices', path: '/updates' },
  { label: 'Contact Campus', path: '/contact' },
] as const;

type OpenDropdown = 'login' | 'services' | null;

export function Navbar({ currentPath, navigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null);
  const navContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        navContainerRef.current &&
        !navContainerRef.current.contains(e.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const handleLink = (path: string) => {
    setOpenDropdown(null);
    setMobileOpen(false);
    navigate(path);
  };

  const isItemActive = (path: string): boolean => {
    if (path.startsWith('/#')) {
      return (
        currentPath === '/' &&
        typeof window !== 'undefined' &&
        window.location.hash === path.slice(1)
      );
    }
    if (path === '/') {
      return (
        currentPath === '/' &&
        (typeof window === 'undefined' || !window.location.hash)
      );
    }
    if (path === '/our-books') {
      return currentPath === '/our-books' || currentPath === '/books';
    }
    if (path === '/jobs') {
      return currentPath === '/jobs' || currentPath === '/careers';
    }
    return (
      currentPath === path ||
      (path === '/courses' && currentPath.startsWith('/courses/'))
    );
  };

  const isLoginGroupActive =
    currentPath === '/login' ||
    currentPath.startsWith('/login/') ||
    currentPath === '/admin-login' ||
    currentPath === '/student-login' ||
    currentPath === '/partner-login' ||
    currentPath === '/partner';

  const isServicesGroupActive =
    currentPath === '/verify' ||
    currentPath.startsWith('/verify/') ||
    currentPath === '/free-tests' ||
    currentPath === '/e-learning' ||
    currentPath === '/pay-now' ||
    currentPath === '/jobs' ||
    currentPath === '/careers';

  const toggleDropdown = (menu: Exclude<OpenDropdown, null>) => {
    setOpenDropdown((prev) => (prev === menu ? null : menu));
  };

  return (
    <header
      ref={navContainerRef}
      className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#CBD5E1]/90 shadow-xs no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="inline-flex items-center gap-2 text-[15px] xl:text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 rounded"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <img
            src="/images/empower-educare-logo.png"
            alt="Empower Educare official logo"
            className="w-9 h-9 xl:w-10 xl:h-10 object-contain shrink-0"
          />
          <span>Empower Educare</span>
        </a>

        {/* Zone 2: Exact Single-Row Desktop Navigation Order */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-0.5 xl:gap-1"
        >
          {PRIMARY_NAV_LINKS.map((item) => {
            const isActive = isItemActive(item.path);
            return (
              <a
                key={item.path}
                href={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  handleLink(item.path);
                }}
                className={`relative inline-flex items-center px-2 xl:px-2.5 py-2 rounded-lg text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#0B1F3A] bg-[#F0F7FF]'
                    : 'text-[#0B1F3A]/85 hover:text-[#174A85] hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className="absolute inset-x-2 -bottom-[11px] h-[3px] rounded-full bg-[#F97316]"
                    aria-hidden="true"
                  />
                )}
              </a>
            );
          })}

          {/* Services Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('services')}
              aria-haspopup="menu"
              aria-expanded={openDropdown === 'services'}
              className={`relative inline-flex items-center gap-1 px-2 xl:px-2.5 py-2 rounded-lg text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                isServicesGroupActive || openDropdown === 'services'
                  ? 'text-[#0B1F3A] bg-[#F0F7FF]'
                  : 'text-[#0B1F3A]/85 hover:text-[#174A85] hover:bg-[#F8FAFC]'
              }`}
            >
              <span>Services</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#174A85] transition-transform duration-150 ${
                  openDropdown === 'services' ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
              {isServicesGroupActive && (
                <span
                  className="absolute inset-x-2 -bottom-[11px] h-[3px] rounded-full bg-[#F97316]"
                  aria-hidden="true"
                />
              )}
            </button>

            {openDropdown === 'services' && (
              <div
                role="menu"
                aria-label="Student & Institute Services"
                className="absolute right-0 mt-2 w-80 rounded-xl border border-[#CBD5E1] bg-white shadow-xl p-1.5 z-50"
              >
                <div className="px-3 py-2 border-b border-[#E2E8F0] mb-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                    Empower Educare Services
                  </p>
                </div>
                {SERVICES_MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item.path);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => handleLink(item.path)}
                      className={`w-full text-left flex items-start gap-3 px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F0F7FF] text-[#0B1F3A]'
                          : 'text-[#0B1F3A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#FFF7ED] text-[#EA580C]">
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[#0B1F3A] leading-tight">
                          {item.label}
                        </span>
                        <span className="block text-[11px] text-[#64748B] mt-0.5 leading-snug">
                          {item.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Login Dropdown (Placed Last After Services: Admin, Student, Franchisee Partner) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('login')}
              aria-haspopup="menu"
              aria-expanded={openDropdown === 'login'}
              className={`relative inline-flex items-center gap-1 px-2 xl:px-2.5 py-2 rounded-lg text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                isLoginGroupActive || openDropdown === 'login'
                  ? 'text-[#0B1F3A] bg-[#F0F7FF]'
                  : 'text-[#0B1F3A]/85 hover:text-[#174A85] hover:bg-[#F8FAFC]'
              }`}
            >
              <span>Login</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#174A85] transition-transform duration-150 ${
                  openDropdown === 'login' ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
              {isLoginGroupActive && (
                <span
                  className="absolute inset-x-2 -bottom-[11px] h-[3px] rounded-full bg-[#F97316]"
                  aria-hidden="true"
                />
              )}
            </button>

            {openDropdown === 'login' && (
              <div
                role="menu"
                aria-label="Login Portal Options"
                className="absolute right-0 mt-2 w-72 rounded-xl border border-[#CBD5E1] bg-white shadow-xl p-1.5 z-50"
              >
                <div className="px-3 py-2 border-b border-[#E2E8F0] mb-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                    Select Role Portal
                  </p>
                </div>
                {LOGIN_MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item.path);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      role="menuitem"
                      onClick={() => handleLink(item.path)}
                      className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F0F7FF] text-[#0B1F3A]'
                          : 'text-[#0B1F3A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0F7FF] text-[#174A85]">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#0B1F3A] leading-tight">
                          {item.label}
                        </span>
                        <span className="block text-[11px] text-[#64748B] mt-0.5 leading-snug">
                          {item.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Conversion CTA + Mobile Drawer Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('/admissions')}
            className="hidden sm:inline-flex items-center justify-center px-3.5 xl:px-4 py-2 text-xs xl:text-sm font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ee-btn-orange shadow-xs"
          >
            Admission Enquiry
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#0B1F3A] hover:bg-[#F0F7FF] border border-[#CBD5E1] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-[#E2E8F0] px-4 py-4 max-h-[84vh] overflow-y-auto shadow-xl ee-reveal space-y-5">
          <div className="pb-3 border-b border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => handleLink('/admissions')}
              className="w-full py-2.5 px-4 text-sm font-bold rounded-lg cursor-pointer ee-btn-orange"
            >
              Admission Enquiry
            </button>
          </div>

          <nav aria-label="Mobile Navigation" className="space-y-5">
            {/* Main Links */}
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Explore
              </p>
              {PRIMARY_NAV_LINKS.map((item) => {
                const isActive = isItemActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleLink(item.path)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFF7ED] text-[#0B1F3A] ring-1 ring-[#F97316]'
                        : 'text-[#0B1F3A] hover:bg-[#F8FAFC] hover:text-[#174A85]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Services */}
            <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Services
              </p>
              {SERVICES_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = isItemActive(item.path);
                return (
                  <button
                    key={`mobile-svc-${item.label}`}
                    type="button"
                    onClick={() => handleLink(item.path)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#FFF7ED] text-[#0B1F3A]'
                        : 'text-[#0B1F3A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#EA580C] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Login Portals (Placed After Services) */}
            <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#174A85] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Login Portals</span>
              </p>
              {LOGIN_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = isItemActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleLink(item.path)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#F0F7FF] text-[#174A85]'
                        : 'text-[#0B1F3A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#174A85] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Additional Links */}
            <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                More
              </p>
              {MOBILE_EXTRA_LINKS.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleLink(item.path)}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#174A85] flex items-center gap-2 cursor-pointer"
                >
                  {item.path === '/#android-app' && (
                    <Smartphone className="w-4 h-4 text-[#F97316] shrink-0" aria-hidden="true" />
                  )}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
