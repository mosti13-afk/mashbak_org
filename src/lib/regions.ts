// Regions for "near me" (UX review 13 Nov 2026, items 28 and 30): the member's city (a dropdown value, Arabic) and an
// event's place (free text in any language) are mapped by the localities named in them. A place that names none has no
// region; online events count as near everyone.

export type Region = "north" | "centre" | "south" | "jerusalem";

const PLACES: Record<Region, string[]> = {
  south: ["بئر السبع", "رهط", "تل السبع", "حورة", "كسيفة", "عرعرة النقب", "شقيب السلام", "اللقية", "النقب", "ديمونا", "أشدود", "عسقلان", "كريات غات", "إيلات",
    "beer sheva", "be'er sheva", "be’er sheva", "beersheba", "rahat", "negev", "ashdod", "ashkelon", "kiryat gat", "kiryat-gat", "eilat", "dimona",
    "באר שבע", "רהט", "נגב", "אשדוד", "אשקלון", "קריית גת", "אילת", "דימונה"],
  jerusalem: ["القدس", "أبو غوش", "بيت نقوبا", "عين نقوبا", "رام الله", "بيت لحم", "jerusalem", "ramallah", "abu ghosh", "bethlehem", "ירושלים", "אבו גוש", "רמאללה"],
  centre: ["تل أبيب", "يافا", "اللد", "الرملة", "الطيبة", "الطيرة", "قلنسوة", "كفر قاسم", "جلجولية", "كفر برا", "رعنانا", "هرتسليا", "بيتح تكفا", "رحوفوت", "رمات غان", "كفار سابا", "نتانيا", "ريشون",
    "tel aviv", "jaffa", "yafo", "lod", "ramla", "taibe", "tayibe", "tira", "qalansawe", "kafr qasim", "kfar qasim", "raanana", "ra'anana", "herzliya", "petah tikva", "petach tikva",
    "rehovot", "ramat gan", "kfar saba", "netanya", "rishon", "holon", "bnei brak", "hod hasharon", "airport city",
    "תל אביב", "יפו", "לוד", "רמלה", "טייבה", "טירה", "קלנסווה", "כפר קאסם", "רעננה", "הרצליה", "פתח תקווה", "רחובות", "רמת גן", "כפר סבא", "נתניה", "ראשון", "חולון"],
  north: ["حيفا", "الناصرة", "عكا", "شفاعمرو", "شفا عمرو", "سخنين", "عرابة", "طمرة", "أم الفحم", "باقة الغربية", "كفر قرع", "عرعرة", "كفر كنا", "يافة الناصرة", "المغار", "طرعان", "الرينة",
    "مجد الكروم", "دير حنا", "كفر ياسيف", "أبو سنان", "الجديدة", "المكر", "يركا", "دالية الكرمل", "عسفيا", "إعبلين", "كابول", "البعنة", "نحف", "الجش", "معليا", "ترشيحا", "فسوطة",
    "حرفيش", "بيت جن", "الفريديس", "جسر الزرقاء", "معاوية", "مصمص", "عاره", "جت", "يوكنعام", "كرمئيل", "طبريا", "صفد", "العفولة", "نهاريا", "تل حاي", "قيسارية", "زيمر", "برطعة",
    "haifa", "nazareth", "akko", "acre", "shefa-'amr", "shefa amr", "shfaram", "sakhnin", "tamra", "umm al-fahm", "umm el-fahem", "baqa", "kafr qara", "yokneam", "karmiel",
    "tiberias", "safed", "afula", "nahariya", "tel hai", "caesarea", "migdal haemek", "matam",
    "חיפה", "נצרת", "עכו", "שפרעם", "סכנין", "טמרה", "אום אל-פחם", "באקה", "כפר קרע", "יקנעם", "כרמיאל", "טבריה", "צפת", "עפולה", "נהריה", "תל חי", "קיסריה", "מגדל העמק", "מת\"ם"],
};

/** The region a city or a place names, or null. The longest name wins ("عرعرة النقب" is the south, "عرعرة" the north). */
export function regionOf(place: string | null | undefined): Region | null {
  const p = (place ?? "").toLowerCase();
  if (!p.trim()) return null;
  let best: { r: Region; n: number } | null = null;
  for (const [r, names] of Object.entries(PLACES) as [Region, string[]][]) {
    for (const n of names) if (p.includes(n.toLowerCase()) && (!best || n.length > best.n)) best = { r, n: n.length };
  }
  return best?.r ?? null;
}

const NAME_RE = new Map<string, RegExp>();
/**
 * Every region a place names, by whole words ("Tel Aviv / Haifa" is the centre and the north; "Tirat Carmel" is not
 * Tira). A name inside a longer one that also matches is left out ("عرعرة النقب" is the south only). For the work
 * preferences (PLAN D95), where a wrong region would hide a job; regionOf stays as it is for "near me".
 */
export function regionsOf(place: string | null | undefined): Region[] {
  const p = (place ?? "").toLowerCase();
  if (!p.trim()) return [];
  const found: { r: Region; start: number; end: number }[] = [];
  for (const [r, names] of Object.entries(PLACES) as [Region, string[]][]) {
    for (const n of names) {
      const name = n.toLowerCase();
      let re = NAME_RE.get(name);
      if (!re) {
        const pre = /^[\u0600-\u06FF]/.test(name) ? "(?:[\u0648\u0641\u0628\u0644\u0643]|\u0644\u0644)?" : /^[\u0590-\u05FF]/.test(name) ? "[\u05D5\u05D1\u05DC\u05DE\u05D4\u05E9]{0,2}" : "";
        re = new RegExp(`(?<![\\p{L}\\p{N}])${pre}${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
        NAME_RE.set(name, re);
      }
      re.lastIndex = 0;
      for (const m of p.matchAll(re)) found.push({ r, start: m.index, end: m.index + m[0].length });
    }
  }
  const kept = found.filter((f) => !found.some((g) => g !== f && g.start <= f.start && f.end <= g.end && g.end - g.start > f.end - f.start));
  return REGIONS.filter((r) => kept.some((f) => f.r === r));
}

export const REGIONS: Region[] = ["north", "centre", "south", "jerusalem"];
export const isRegion = (v: string | null | undefined): v is Region => (REGIONS as string[]).includes(v ?? "");
/** The localities of a region, lower case, for a search in the database (the jobs "Region" filter, 15 Nov 2026). */
export const regionPlaces = (r: Region): string[] => PLACES[r].map((p) => p.toLowerCase());
