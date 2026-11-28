import { MessageCircle } from 'lucide-react';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../config/campusContact';

export function FloatingWhatsAppButton() {
  const href = getOfficialWhatsAppQuickConnectUrl();

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`WhatsApp Enquiry on ${CAMPUS_CONTACT.whatsappDisplay ?? '+91 80812 11830'}`}
      className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#15803D] px-4 py-3 text-sm font-semibold text-white shadow-lg ring-1 ring-white/20 transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316] whitespace-nowrap shrink-0"
    >
      <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>WhatsApp Enquiry</span>
    </a>
  );
}
