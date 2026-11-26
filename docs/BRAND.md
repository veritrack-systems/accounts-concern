# Brand system

The identity preserves the supplied AC monogram: serif capitals, a flowing S-curve with a parallel hairline, and an inset border interrupted by the curve. The new website pairs this distinctive mark with an editorial layout and a restrained, warm palette.

## Position and voice

Professional financial expertise with personal attention, for individuals, SMEs, start-ups, corporates, NGOs and donor-funded projects across Ghana. The communication priorities are accurate records, compliance, credible reporting, stronger controls and better decisions.

Speak clearly and concretely. Lead with the client benefit, explain how the work helps, then state the next step. Be assured, attentive and practical. Avoid guarantees, unsupported credentials, invented client endorsements, and claims about tax savings. Independence and objectivity must remain visible in audit descriptions.

The approved public name, service descriptor, brand promise, partner details and contact information are maintained in [firm.ts](../apps/web/config/firm.ts). The service descriptions, full scopes, client benefits and CTA wording are in [services.ts](../apps/web/lib/services.ts).

## Colour

| Token | Hex | Role |
|---|---|---|
| Burgundy | #6A021D | Master mark, links, primary buttons, principal brand surfaces |
| Deep burgundy | #450D1D | Footer, display text, secondary dark surfaces |
| Ivory | #F8F5F0 | Primary website canvas |
| Parchment | #EEE8DF | Secondary surfaces and quiet section contrast |
| Brass | #B99355 | Fine rules, decorative accents, restrained details |
| Ink | #292425 | Body text |
| Muted | #4F4846 | Supporting copy |
| Line | #DCD3C9 | Dividers and panel outlines |
| White | #FFFFFF | Cards and primary button text |

Both JPEG logo crops share the modal RGB value (106, 2, 29): #6A021D. This is the sampled source colour, rather than the approximate reference supplied in the brief. JPEG compression produces small variations around that value. The mark was traced from the larger crop using a white-channel threshold and cleaned into six contours with 2.2px simplification and smooth curve segments; it is a faithful raster-derived vector, not an original illustrator master.

Use approximately 65% light canvas, 25% burgundy, 8% typography and 2% brass. Body text uses ink or muted on ivory. Primary buttons use white on burgundy. Brass is not body text on a light background. Body and supporting copy clear a 7:1 contrast ratio on the light surfaces; controls clear WCAG AA. Pairings are checked by the brand tests.

RGB values are the digital masters. For professional print, ask the printer to proof the burgundy using their paper and ICC profile; the PDF exports contain RGB colours and are not a certified CMYK or PDF/X press file.

## Logo

Source vectors live in [the asset folder](../packages/brand/assets). Public copies in the web app are checked against these masters.

- Full mark: burgundy rectangle and white artwork.
- White mark: transparent background for burgundy or equally dark surfaces.
- Burgundy mark: transparent background for ivory or white.
- Horizontal wordmarks are generated from the firm configuration by the export script.
- Preserve the 1158:868 aspect ratio, the inset border and both curves.
- Clear space: at least 12% of the mark width on each side.
- Detailed mark minimum: 58px on screen or 18mm in print. The favicon retains the full recognisable silhouette; its fine hairline naturally becomes less visible at tiny sizes.
- Do not stretch, rotate, recolour individual letters, add shadows, crop off the curve, or place the white mark on a light surface.

## Typography and layout

Source Serif 4 is used for the wordmark, large headings and selective italic phrases. Plus Jakarta Sans is used for navigation, body text, forms and numerical information. Both are bundled as local variable WOFF2 fonts with their upstream SIL Open Font Licences in [fonts](../packages/brand/fonts). The supplied font subsets cover Latin text and the punctuation used by the site.

| Element | Specification |
|---|---|
| Hero heading | 44–68px desktop; 40–48px mobile, balanced leading |
| Section heading | 30–44px, serif regular |
| Body | 16px, generous 1.8 line height |
| Small supporting text | 15px; minor labels 13px |
| Eyebrow | 13px, sans semibold, 0.08em tracking |
| Grid | 1240px maximum, 32px desktop / 20px mobile side margins |
| Spacing | 4px base unit; 88–96px desktop / 56px mobile sections |
| Corners | 4px controls, 8px panels; mostly square editorial surfaces |
| Icons | Lucide line icons, typically 1.2–1.5px stroke |

Use whitespace, fine rules and the mark’s flowing line as the visual vocabulary. Photography should be natural and professional, with consistent neutral crops. The homepage uses a licensed stock photograph of a report review; source and licence details are in [ASSETS.md](ASSETS.md). Supporting text sits beneath the image rather than over it. The supplied partner image is low resolution (198 × 248px): it is displayed at a modest size without inventing facial detail. The missing portrait uses initials. Respect reduced motion settings and preserve visible keyboard focus.

## Applications and exports

Run `npm run brand:export`. The generated `dist/brand` folder contains:

- A standalone HTML brand presentation with embedded fonts and vectors.
- Three SVG mark variants, a PNG mark, and two horizontal SVG wordmarks.
- Front and back business cards for each partner.
- An A4 letterhead template.
- A table-based HTML email signature for each partner.
- A 1200 × 1200px social post template.
- The brand guide and licensed font files.

Generated files remain outside source control to preserve the single source of firm literals. Regenerate them after changing the firm config or brand tokens. The browser preview supports direct printing. Business card canvases are 96 × 56mm, including 3mm bleed on each edge, for a 90 × 50mm trim. The safe content inset is at least 5mm from trim. Confirm trim/bleed settings with the printer. Email signatures embed the PNG for offline review; mail clients may strip data URLs, so upload the image to the final public host and replace its source when installing a signature.

The local capture script `npm run brand:capture` creates print PDFs, social PNGs and website screenshots. It requires a production build and a site server at http://127.0.0.1:3000. Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome instead of a Playwright browser download.

## Content verification and decisions

The document XML, all six text-box containers, document hyperlink relationships and the single embedded JPEG were read. Four text boxes are duplicated partner cards in Word’s fallback representation; two are empty. Text was deduplicated rather than displaying each fallback twice.

All six service scopes, client benefits and CTA labels were carried into the site. Audit authorisation and eligibility conditions and the valuation competence condition remain intact. The property gallery, about narrative, mission, vision and six values were also included. No listing or property photography was supplied; the gallery therefore has an honest empty state.

The user explicitly confirmed both supplied partner email domains, confirmed the portrait assignment and partner publication consent, and selected the second contact number as the main line. These decisions are recorded in the firm configuration. Partner biographies follow the document; numerical experience and professional memberships should be maintained as the source changes. A client name in a biography records the document’s professional history and is not presented as an endorsement.

No office hours, digital address, testimonials, client statistics or unsupplied portraits were invented. The existing example site URL remains a development fallback; set `NEXT_PUBLIC_SITE_URL` to the real origin before deployment. The existing deployment approval process remains documented in [DEPLOYMENT.md](DEPLOYMENT.md).
