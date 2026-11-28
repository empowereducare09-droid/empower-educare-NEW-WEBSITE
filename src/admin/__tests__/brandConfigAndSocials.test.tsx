// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Footer } from '../../components/Footer';
import { GoogleReviewsBanner } from '../../components/GoogleReviewsBanner';
import { SocialLinksBar } from '../../components/SocialLinksBar';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  buildPrimaryWhatsAppCourseUrl,
  SOCIAL_LINK_ITEMS,
} from '../../data/brandConfig';

afterEach(() => {
  cleanup();
});

describe('Official Brand Contact, Social Links, Google Reviews & Portals', () => {
  it('stores exact verified Primary/Secondary WhatsApp numbers, social channels, Android App, and web portals', () => {
    expect(BRAND_CONTACT.primaryWhatsApp.url).toBe('https://wa.me/918081211830');
    expect(BRAND_CONTACT.secondaryWhatsApp.url).toBe('https://wa.me/918081726401');
    expect(BRAND_LINKS.youtube).toBe('https://www.youtube.com/@EmpowerEducareIndiaPvtLtd');
    expect(BRAND_LINKS.instagram).toBe('https://www.instagram.com/empower.educare/');
    expect(BRAND_LINKS.facebook).toBe('https://www.facebook.com/EmpowerEducareIndiaPvtLtd/');
    expect(BRAND_LINKS.x).toBe('https://x.com/EMPOWER_EDUCARE');
    expect(BRAND_LINKS.pinterest).toBe('https://in.pinterest.com/empowervns/');
    expect(BRAND_LINKS.androidApp).toBe(
      'https://play.google.com/store/apps/details?id=co.learnol.gsmor&pli=1'
    );
    expect(BRAND_LINKS.officialCoursePortal).toBe('https://empowereducare.com/course');
    expect(BRAND_LINKS.officialMainWebsite).toBe('https://www.empowereducare.in/');
    expect(BRAND_LINKS.googleReviews).toContain(
      'Empower+Educare+India+Pvt.+Ltd.+/+IFAP+Institute+%28Tally+Academy%29+Reviews'
    );
    expect(BRAND_METRICS.googleRating).toBe(4.7);
  });

  it('builds prefilled course inquiry URLs routed to Primary WhatsApp (+91 8081211830)', () => {
    const url = buildPrimaryWhatsAppCourseUrl({
      courseName: 'AI Powered ADCA',
      learningMode: 'Online or Optional Varanasi Classroom',
    });
    expect(url.startsWith('https://wa.me/918081211830?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('AI Powered ADCA');
    expect(decodeURIComponent(url)).toContain('Online or Optional Varanasi Classroom');
  });

  it('renders all 7 branded social/platform buttons with safe external rel attributes', () => {
    render(<SocialLinksBar showLabels />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(SOCIAL_LINK_ITEMS.length);
    for (const link of links) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(screen.getByRole('link', { name: /YouTube Channel/i }).getAttribute('href')).toBe(
      BRAND_LINKS.youtube
    );
    expect(screen.getByRole('link', { name: /Instagram/i }).getAttribute('href')).toBe(
      BRAND_LINKS.instagram
    );
    expect(screen.getByRole('link', { name: /Facebook Page/i }).getAttribute('href')).toBe(
      BRAND_LINKS.facebook
    );
    expect(screen.getByRole('link', { name: /X \(Twitter\)/i }).getAttribute('href')).toBe(
      BRAND_LINKS.x
    );
    expect(screen.getByRole('link', { name: /Pinterest/i }).getAttribute('href')).toBe(
      BRAND_LINKS.pinterest
    );
    expect(screen.getByRole('link', { name: /Google Play Android App/i }).getAttribute('href')).toBe(
      BRAND_LINKS.androidApp
    );
    expect(screen.getByRole('link', { name: /4\.7★ Google Reviews/i }).getAttribute('href')).toBe(
      BRAND_LINKS.googleReviews
    );
  });

  it('renders 4.7★ Google Reviews trust banner and Footer with both WhatsApp numbers and web portals', () => {
    render(
      <>
        <GoogleReviewsBanner variant="home" showSocialBar />
        <Footer navigate={() => {}} />
      </>
    );

    expect(
      screen.getByRole('heading', {
        name: /4\.7★ Rated on Google — Empower Educare India Pvt\. Ltd\. \/ IFAP Institute, Varanasi/i,
      })
    ).toBeTruthy();
    expect(screen.getAllByText(/Nichibagh, Varanasi/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Primary WhatsApp: \+91 80812 11830/i })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Secondary Support: \+91 80817 26401/i }).getAttribute('href')
    ).toContain('https://wa.me/918081726401');
    expect(screen.getAllByRole('link', { name: /empowereducare\.com\/course/i })[0]?.getAttribute('href')).toBe(
      'https://empowereducare.com/course'
    );
    expect(screen.getAllByRole('link', { name: /www\.empowereducare\.in/i })[0]?.getAttribute('href')).toBe(
      'https://www.empowereducare.in/'
    );
  });
});
