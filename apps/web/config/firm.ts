/** All public identity, partner and contact data belongs here. */
export const firm = {
  name: "Accounts Concern",
  tagline: "Accounting · Audit · Tax · Advisory",
  promise: "Clarity in your numbers. Confidence in your next move.",
  /** General enquiries inbox. */
  email: "info@acconcern.com",
  /** Consultations and appointments. */
  consultationsEmail: "kingsley.owusu@acconcern.com",
  /** Help and support. */
  supportEmail: "support@acconcern.com",
  phone: "+233 (0)244 857 227",
  phoneE164: "+233244857227",
  secondaryPhone: "+233 (0)598 188 799",
  secondaryPhoneE164: "+233598188799",
  url: "https://www.acconcern.com",
  address: {
    street: "Nyamekye Junction, off George Walker Bush Highway, near Hotel De Kofcee",
    postalAddress: "P.O. Box ML 595, Mallam, Accra, Ghana",
    locality: "Accra",
    region: "Greater Accra",
    country: "Ghana",
    countryCode: "GH",
  },
  // No office hours or digital address were supplied; do not invent them.
  approval: {
    partnerEmailsConfirmed: true,
    headshotIdentityConfirmed: true,
    partnerPublicationConsent: true,
    mainPhoneConfirmed: true,
  },
} as const;

export const partners = [
  {
    fullName: "Mr. Kingsley Owusu",
    initials: "KO",
    title: "Managing Partner",
    specialisms: "Accounting | Taxation | Business Advisory",
    email: firm.consultationsEmail,
    phone: firm.phone,
    phoneE164: firm.phoneE164,
    photo: "/team/kingsley-owusu.jpg",
    biography: "Kingsley Owusu leads our accounting, taxation and business advisory work. He holds a BSc in Accounting from the University of Professional Studies, Accra (2011–2014). His professional background includes ACCA finalist status and five years of progressive accountancy experience.",
    background: "His experience includes serving as Assistant Accountant at Kumasi Catering Rest House Limited and as Accountant at Kumasi Waste Management Limited. He has taught financial accounting, management accounting, financial management and taxation to undergraduate and graduate students at private institutions, including Business Management and Financial Institute and Mastec Educational Complex.",
  },
  {
    fullName: "Mr. Kwamena Bintu",
    initials: "KB",
    title: "Audit Partner",
    specialisms: "Taxation and Auditing",
    email: "kwamena.bintu@acconcern.com",
    phone: "+233 (0)24 915 0334",
    phoneE164: "+233249150334",
    photo: "/team/kwamena-bintu.jpg",
    biography: "Kwamena Bintu is a Chartered Accountant and a member of ACCA and the Institute of Chartered Accountants, Ghana (ICAG). He holds a BSc in Accounting from the University of Professional Studies, Accra (2014). His audit and accountancy background spans seven years of experience.",
    background: "From 2012 to 2014, he was Finance Manager at Jah Nicorf Limited, developing business proposals and financial projections for construction tenders. His profile lists financial consultancy for Kolgan Consult Limited, Synergy MEP Limited, Lexbert Multimedia Limited and Obaatanpa Mothercare, and board roles at Lexbert Multimedia Limited and Obaatanpa Mother Limited. His audit review experience includes Deng Limited, Alshan Agro Limited, Ghana National Association of the Deaf and Sea 2 See Foundation, alongside government projects and FOAT assessment reporting.",
  },
] as const;

export const contactLines = [
  { label: "Main line", phone: firm.phone, phoneE164: firm.phoneE164 },
  { label: "Alternative line", phone: firm.secondaryPhone, phoneE164: firm.secondaryPhoneE164 },
] as const;

export const whatsappUrl = `https://wa.me/${firm.phoneE164.replace("+", "")}`;
export type Firm = typeof firm;
