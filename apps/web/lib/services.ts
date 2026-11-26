export type Service = {
  slug: string; title: string; nav: string; short: string; summary: string;
  overview: string[]; audience: string; includes: string[]; benefits: string[];
  cta: string; prepare: string[]; bookingTopic: string;
};

// Full service scopes, client benefits and CTA wording transcribed from the supplied document.
export const services: Service[] = [
  {
    "slug": "accounting",
    "title": "Accounting",
    "nav": "Accounting",
    "short": "Reliable financial reporting. A clearer picture of your performance.",
    "summary": "We provide comprehensive accounting services designed to help individuals and businesses maintain accurate financial records, understand their financial performance and make informed financial decisions.",
    "overview": [
      "We provide comprehensive accounting services designed to help individuals and businesses maintain accurate financial records, understand their financial performance and make informed financial decisions.",
      "Our accounting professionals assist clients in preparing, reviewing and presenting financial information in accordance with applicable accounting standards and regulatory requirements."
    ],
    "audience": "Individuals, businesses and organisations that need reliable accounts and financial reporting.",
    "includes": [
      "Preparation of annual financial statements.",
      "Preparation of management accounts.",
      "Preparation of income statements and statements of financial position.",
      "Preparation of cash flow statements.",
      "Financial statement review and analysis.",
      "Preparation of financial reports for management and stakeholders.",
      "Accounting records reconstruction and correction.",
      "Accounting policy development and implementation.",
      "Financial reporting under applicable IFRS and other relevant accounting frameworks.",
      "Assistance with financial reporting compliance."
    ],
    "benefits": [
      "Accurate and reliable financial information.",
      "Better understanding of business performance.",
      "Improved financial planning and decision-making.",
      "Compliance with applicable financial reporting requirements.",
      "Greater confidence among investors, lenders and other stakeholders."
    ],
    "cta": "Request Accounting Services",
    "prepare": [
      "Your accounting records and trial balance",
      "Bank statements and supporting documentation",
      "Prior financial statements and reporting requirements"
    ],
    "bookingTopic": "accounting"
  },
  {
    "slug": "bookkeeping",
    "title": "Bookkeeping",
    "nav": "Bookkeeping",
    "short": "Organised, up-to-date records that give your business room to grow.",
    "summary": "We understand that accurate bookkeeping is the foundation of sound financial management. We provide professional bookkeeping services that help businesses maintain complete, accurate and up-to-date financial records.",
    "overview": [
      "We understand that accurate bookkeeping is the foundation of sound financial management. We provide professional bookkeeping services that help businesses maintain complete, accurate and up-to-date financial records.",
      "Our services enable business owners to concentrate on running their businesses while we take responsibility for organizing and maintaining their financial transactions."
    ],
    "audience": "Business owners who need complete, accurate and current records, from start-ups to established businesses.",
    "includes": [
      "Recording daily business transactions.",
      "Maintenance of sales and purchase ledgers.",
      "Accounts payable and receivable management.",
      "Bank and cash reconciliations.",
      "Payroll record management.",
      "Inventory records management.",
      "Fixed asset registers and depreciation schedules.",
      "Preparation of trial balances.",
      "Monthly, quarterly and annual bookkeeping.",
      "Accounting software setup and maintenance.",
      "QuickBooks accounting software implementation and support.",
      "Catch-up bookkeeping and correction of accounting records."
    ],
    "benefits": [
      "Accurate and organized financial records.",
      "Timely identification of outstanding debts.",
      "Better cash flow monitoring.",
      "Reduced bookkeeping errors.",
      "Easier preparation of financial statements.",
      "Reliable information for tax compliance."
    ],
    "cta": "Get Bookkeeping Support",
    "prepare": [
      "Bank and mobile-money statements",
      "Sales invoices, purchase receipts and supplier statements",
      "Payroll records and details of your accounting software"
    ],
    "bookingTopic": "bookkeeping"
  },
  {
    "slug": "taxation",
    "title": "Taxation",
    "nav": "Taxation",
    "short": "Navigate your obligations with confidence. Stay ahead of compliance.",
    "summary": "We provide professional taxation services to individuals, businesses and corporate organizations. We help clients understand their tax obligations, comply with applicable tax laws and manage their tax affairs effectively.",
    "overview": [
      "We provide professional taxation services to individuals, businesses and corporate organizations. We help clients understand their tax obligations, comply with applicable tax laws and manage their tax affairs effectively.",
      "Our approach focuses on tax compliance, proper tax planning and minimizing exposure to tax penalties and interest from tax authorities."
    ],
    "audience": "Individuals, businesses and corporates managing tax registration, returns, planning or a GRA assessment.",
    "includes": [
      "Corporate income tax computation and filing.",
      "Individual income tax preparation and filing.",
      "Value Added Tax (VAT) advisory and compliance.",
      "Pay As You Earn (PAYE) computations and compliance.",
      "Withholding tax computations and returns.",
      "Tax planning and advisory services.",
      "Tax health checks and reviews.",
      "Tax audit support and representation.",
      "Tax clearance certificate assistance.",
      "Tax registration and compliance support.",
      "Tax reconciliation and resolution of tax discrepancies.",
      "Assistance with tax objections and appeals."
    ],
    "benefits": [
      "Improved tax compliance.",
      "Reduced risk of penalties and interest.",
      "Better understanding of tax obligations.",
      "Effective tax planning.",
      "Professional support during tax audits and assessments.",
      "More efficient management of tax-related matters."
    ],
    "cta": "Request Tax Advisory Services",
    "prepare": [
      "Tax registrations and prior returns",
      "Financial records and withholding certificates",
      "GRA correspondence, assessments or outstanding queries"
    ],
    "bookingTopic": "tax"
  },
  {
    "slug": "internal-audit",
    "title": "Internal audit outsourcing",
    "nav": "Internal audit outsourcing",
    "short": "Stronger controls. Better accountability. Practical risk management.",
    "summary": "We provide outsourced internal audit services to organizations seeking to strengthen their internal control systems, improve operational efficiency, manage business risks and promote accountability.",
    "overview": [
      "We provide outsourced internal audit services to organizations seeking to strengthen their internal control systems, improve operational efficiency, manage business risks and promote accountability.",
      "We work with management and governing bodies to evaluate the effectiveness of internal controls, identify weaknesses in business processes and recommend practical solutions to improve organizational performance.",
      "Our outsourced internal audit services offer organizations access to professional audit expertise without the cost of maintaining a full-time internal audit department."
    ],
    "audience": "Management teams, boards and audit committees seeking professional internal audit expertise.",
    "includes": [
      "Development of internal audit plans and programmes.",
      "Assessment and evaluation of internal control systems.",
      "Financial and operational audits.",
      "Compliance audits.",
      "Procurement and expenditure audits.",
      "Payroll and human resource audits.",
      "Inventory and stores management audits.",
      "Revenue assurance and expenditure reviews.",
      "Risk assessment and management.",
      "Fraud risk assessment and prevention reviews.",
      "Review of accounting and financial management systems.",
      "Investigation of identified irregularities, where appropriately commissioned.",
      "Preparation of internal audit reports.",
      "Follow-up reviews to assess implementation of audit recommendations.",
      "Advisory support to audit committees and management."
    ],
    "benefits": [
      "Stronger internal control systems.",
      "Early identification of financial and operational risks.",
      "Improved accountability and transparency.",
      "Reduction in financial leakages and operational inefficiencies.",
      "Improved compliance with internal policies and applicable regulations.",
      "Better protection of organizational assets.",
      "Improved corporate governance."
    ],
    "cta": "Outsource Your Internal Audit",
    "prepare": [
      "Your organisational structure and process documentation",
      "Policies, prior audit reports and risk registers",
      "The areas and reporting period you want reviewed"
    ],
    "bookingTopic": "internal-audit"
  },
  {
    "slug": "external-audit",
    "title": "External audit",
    "nav": "External audit",
    "short": "Independent assurance that builds confidence in your financial information.",
    "summary": "We provide external audit and assurance services aimed at enhancing the credibility, reliability and transparency of financial information.",
    "overview": [
      "We provide external audit and assurance services aimed at enhancing the credibility, reliability and transparency of financial information.",
      "We undertake independent examinations of financial statements and relevant accounting records to assess whether financial information presents fairly, in all material respects, the financial position and financial performance of an organization in accordance with the applicable financial reporting framework.",
      "Our approach emphasizes professional integrity, independence, objectivity and compliance with applicable auditing standards."
    ],
    "audience": "Companies, NGOs, institutions and donor-funded projects with statutory, stakeholder or contractual reporting needs.",
    "includes": [
      "Statutory financial statement audits, where authorized and eligible.",
      "Annual financial statement audits.",
      "Independent financial audits.",
      "Special-purpose audits.",
      "Project and donor-funded audits.",
      "NGO and institutional audits.",
      "Financial statement verification.",
      "Examination of accounting records and supporting documentation.",
      "Evaluation of accounting policies and estimates.",
      "Assessment of internal controls relevant to the audit.",
      "Audit findings and recommendations.",
      "Preparation and issuance of independent auditor's reports, where professionally authorized."
    ],
    "benefits": [
      "Increased credibility of financial statements.",
      "Improved confidence among shareholders and stakeholders.",
      "Identification of material financial reporting weaknesses.",
      "Improved accountability and corporate governance.",
      "Greater confidence among lenders, investors and donors.",
      "Support for statutory and contractual reporting obligations."
    ],
    "cta": "Request External Audit Services",
    "prepare": [
      "Draft financial statements and accounting records",
      "Prior audit reports and management letters",
      "Applicable statutory, donor or contractual reporting requirements"
    ],
    "bookingTopic": "audit"
  },
  {
    "slug": "business-advisory",
    "title": "Business advisory",
    "nav": "Business advisory",
    "short": "Practical financial insight for better decisions and sustainable growth.",
    "summary": "We provide business advisory services to entrepreneurs, start-ups, established businesses and corporate organizations seeking to improve financial performance, strengthen business operations and achieve sustainable growth.",
    "overview": [
      "We provide business advisory services to entrepreneurs, start-ups, established businesses and corporate organizations seeking to improve financial performance, strengthen business operations and achieve sustainable growth.",
      "We combine accounting knowledge, financial analysis and business management expertise to provide practical recommendations that support business growth, operational efficiency and long-term financial sustainability.",
      "Our objective is to help clients make informed business decisions and identify opportunities for improved performance."
    ],
    "audience": "Entrepreneurs, start-ups, established businesses and corporates planning growth, financing or operational improvements.",
    "includes": [
      "Business plan preparation and review.",
      "Business feasibility studies.",
      "Financial feasibility assessments.",
      "Financial forecasting and budgeting.",
      "Cash flow forecasting and management.",
      "Business performance analysis.",
      "Financial modelling.",
      "Cost analysis and cost management.",
      "Business process improvement.",
      "Financial management consultancy.",
      "Investment appraisal and project evaluation.",
      "Business restructuring and turnaround advisory.",
      "Management reporting and performance monitoring.",
      "Start-up business advisory.",
      "Business valuation support, subject to appropriate professional competence.",
      "Strategic planning and business growth advisory."
    ],
    "benefits": [
      "Better-informed business decisions.",
      "Improved financial planning and budgeting.",
      "Identification of growth opportunities.",
      "Better cost control and resource allocation.",
      "Improved profitability and cash flow management.",
      "Stronger business sustainability.",
      "Better preparation for investment and financing opportunities."
    ],
    "cta": "Speak to a Business Adviser",
    "prepare": [
      "Your business goals and the decision you need to make",
      "Recent management accounts and cash-flow information",
      "Business plans, budgets or investment proposals"
    ],
    "bookingTopic": "advisory"
  }
];

export function getService(slug: string): Service | undefined {
  return services.find(service => service.slug === slug);
}
