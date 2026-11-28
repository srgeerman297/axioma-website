// Facts used in page metadata, structured data and share images. Change them here only.
export const SITE = Object.freeze({
  url: 'https://axioma-corp.com/',
  name: 'AXIOMA Corporate Services',
  legalName: 'AXIOMA Corporate Services VBA',
  email: 'info@axioma-corp.com',
  phone: '+297 744 0399',
  address: Object.freeze({ street: 'Tamarijn 9-S, Ayo', locality: 'Aruba' }),
  areaServed: Object.freeze(['Aruba', 'Curaçao', 'Sint Maarten', 'Suriname']),
  services: Object.freeze(['Risk management', 'Compliance and AML/CFT', 'Internal and external audit', 'FinTech', 'Managed Finance', 'Training']),
  sameAs: Object.freeze([
    'https://www.linkedin.com/company/axioma-aruba/',
    'https://www.facebook.com/AxiomaAruba',
    'https://www.instagram.com/axioma_corp_services/',
  ]),
  // Public Microsoft Bookings page for "Book a consultation" and the scoping-call buttons.
  // Empty = each button keeps its current target (contact section, email or /contact).
  bookingUrl: '',
});

/** href for a booking button: the Bookings page once set, otherwise the button's old target. */
export const booking = (fallback) => SITE.bookingUrl || fallback;
/** Open the external Bookings page in a new tab; nothing extra while falling back. */
export const bookingAttrs = SITE.bookingUrl ? { target: '_blank', rel: 'noopener' } : {};
