/**
 * Shared specialty-category matching for doctor lists — used by the Doctors
 * tab "Nearby Doctors" chips and the All Doctors filter chips so both views
 * narrow results with identical semantics.
 *
 * - 'General' / 'All' -> permissive default: no narrowing, so the proximity
 *   list shows every location-eligible doctor (parity with the All Doctors
 *   master list). A literal specialty.includes('general') matches essentially
 *   no real veterinary specialty and emptied the section by default.
 * - Otherwise         -> keyword match against the doctor's specialty so
 *   real-world strings still match their category, e.g. 'Veterinary Surgeon'
 *   matches 'Surgery', and both UK/US spellings match 'Gynaecology'.
 */
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Medicine: ['medicine', 'medical'],
  Surgery: ['surgery', 'surgeon', 'surgical'],
  Gynaecology: ['gynaecol', 'gynecol'],
  Dermatology: ['dermatol', 'skin'],
  'Avian & Co.': ['avian', 'poultry', 'bird'],
};

export function matchesDoctorCategory(
  specialty: string | null | undefined,
  category: string | null | undefined,
): boolean {
  if (!category || category === 'General' || category === 'All') return true;
  const keywords = CATEGORY_KEYWORDS[category];
  if (!keywords) return true;
  const spec = (specialty || '').trim().toLowerCase();
  return keywords.some((keyword) => spec.includes(keyword));
}
