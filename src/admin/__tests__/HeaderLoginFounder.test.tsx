// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Navbar } from '../../components/Navbar';
import { AboutFounderPage, FOUNDER_AUTHORED_BOOKS } from '../../pages/AboutFounderPage';
import { LoginPortalPage } from '../../pages/LoginPortalPage';

describe('Header Navigation Order, Role Login Portals & Founder Profile (Ashish Verma)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders desktop primary navigation in exact requested order with active Login and Services dropdowns', () => {
    const navigate = vi.fn();
    render(<Navbar currentPath="/" navigate={navigate} />);

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });

    // Verify exact left-to-right order of top-level links & dropdown triggers
    const topLevelLabels = Array.from(nav.querySelectorAll(':scope > a, :scope > div > button')).map(
      (el) => el.textContent?.trim() ?? ''
    );
    expect(topLevelLabels).toEqual([
      'Home',
      'About',
      'Founder',
      'Courses',
      'Our e-Books',
      'Franchisee Partner',
      'Services',
      'Login',
    ]);

    // Open Login dropdown and verify all 3 distinct role login routes
    fireEvent.click(within(nav).getByRole('button', { name: /^Login$/i }));
    const loginMenu = screen.getByRole('menu', { name: /Login Portal Options/i });
    expect(within(loginMenu).getByRole('menuitem', { name: /Admin Login/i })).toBeTruthy();
    expect(within(loginMenu).getByRole('menuitem', { name: /Student Login/i })).toBeTruthy();
    expect(
      within(loginMenu).getByRole('menuitem', { name: /Franchisee Partner Login/i })
    ).toBeTruthy();

    fireEvent.click(within(loginMenu).getByRole('menuitem', { name: /Franchisee Partner Login/i }));
    expect(navigate).toHaveBeenCalledWith('/partner-login');

    // Open Services dropdown and verify exact 4 services (Jobs & Placements inside Services; no duplicate Books/Franchise)
    fireEvent.click(within(nav).getByRole('button', { name: /^Services$/i }));
    const servicesMenu = screen.getByRole('menu', { name: /Student & Institute Services/i });
    for (const label of [
      'Verify Certificate',
      'Free Online Tests',
      'Pay Fees Online',
      'Jobs & Placements',
    ]) {
      expect(
        within(servicesMenu).getByRole('menuitem', { name: new RegExp(label, 'i') })
      ).toBeTruthy();
    }
    expect(within(servicesMenu).queryByRole('menuitem', { name: /Books & E-Books/i })).toBeNull();
    expect(within(servicesMenu).queryByRole('menuitem', { name: /Franchise Partners/i })).toBeNull();

    fireEvent.click(within(servicesMenu).getByRole('menuitem', { name: /Jobs & Placements/i }));
    expect(navigate).toHaveBeenCalledWith('/jobs');
  });

  it('provides separate active login views for Admin, Student, and Franchisee Partner without exposing raw credentials', () => {
    const navigate = vi.fn();

    // 1. Admin Login view
    const { rerender } = render(<LoginPortalPage role="admin" navigate={navigate} />);
    expect(screen.getByRole('heading', { name: /Admin Login — Master Admin Console/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open Master Admin Console/i }));
    expect(navigate).toHaveBeenCalledWith('/admin');

    // 2. Student Login view
    rerender(<LoginPortalPage role="student" navigate={navigate} />);
    expect(screen.getByRole('heading', { name: /Student Login — Learning Portal & LMS/i })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Student ID \/ Registered Email or Mobile/i), {
      target: { value: 'EE-STU-2026-0201' },
    });
    fireEvent.change(screen.getByLabelText(/Password \/ Access PIN/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Student Portal/i }));
    expect(navigate).toHaveBeenCalledWith('/student');

    // 3. Franchisee Partner Login view
    rerender(<LoginPortalPage role="partner" navigate={navigate} />);
    expect(
      screen.getByRole('heading', { name: /Franchisee Partner Login — Authorized Centers/i })
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Authorized Center \/ Partner Code/i), {
      target: { value: 'EE-PTR-VNS-01' },
    });
    fireEvent.change(screen.getByLabelText(/Registered Partner Email/i), {
      target: { value: 'director@kashiskills.in' },
    });
    fireEvent.change(screen.getByLabelText(/Partner Password/i), {
      target: { value: 'partnerpass99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));
    expect(
      screen.getByText(/Center code EE-PTR-VNS-01 has been queued for live server authentication/i)
    ).toBeTruthy();

    // Never expose raw demo passwords
    expect(document.body.textContent ?? '').not.toMatch(/admin123|password123/i);
  });

  it('populates FounderPage with Ashish Verma official qualifications, experience, sister ventures, Since 2003 branding, and all 16 authored books', () => {
    const navigate = vi.fn();
    render(<AboutFounderPage initialTab="founder" navigate={navigate} />);

    const text = document.body.textContent ?? '';

    // Qualifications
    expect(text).toMatch(/PGDCA/);
    expect(text).toMatch(/M\.Sc\. IT/);
    expect(text).toMatch(/Tally Certified Professional/i);
    expect(text).toMatch(/ICB, London/);

    // Prior experience & institutional leadership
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

    // Sister ventures
    expect(text).toMatch(/Advertify\.in/);
    expect(text).toMatch(/2021/);
    expect(text).toMatch(/The Accountant Chamber/);

    // Strict Since 2003 rule (no numeric year counters or pending placeholders)
    expect(text).not.toMatch(/20\+\s*years|22\+\s*years|23\+\s*years|pending owner confirmation/i);

    // All 16 official authored books present
    expect(FOUNDER_AUTHORED_BOOKS).toHaveLength(16);
    const expectedTitles = [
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
      'Excel Expert / Advance Excel',
      'MS Office Expert',
    ];
    for (const title of expectedTitles) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }

    // Category filter works cleanly
    fireEvent.click(screen.getByRole('button', { name: /TallyPrime & Taxation \(4\)/i }));
    expect(screen.getByRole('heading', { name: 'TallyPrime Ultimate Vol 1 & 2' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'HR Management' })).toBeNull();

    // Store CTA routes to /our-books
    fireEvent.click(screen.getByRole('button', { name: /Explore Our e-Books Store/i }));
    expect(navigate).toHaveBeenCalledWith('/our-books');
  });
});
