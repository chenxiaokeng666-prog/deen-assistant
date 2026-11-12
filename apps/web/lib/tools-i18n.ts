import type { Locale } from "@/lib/i18n";

type Dict = Record<string, string>;
const en: Dict = {
  prayerTitle: "Prayer times", ramadanTitle: "Ramadan timetable", zakatTitle: "Zakat calculator",
  place: "Place", placeHint: "City or area, e.g. Dhaka", find: "Find", useGps: "Use my location", usingPlace: "Using", method: "Calculation method", auto: "Auto (for your region)",
  asr: "Asr school", asrAuto: "Auto", asrStandard: "Standard (Shafi'i, Maliki, Hanbali)", asrHanafi: "Hanafi", date: "Date", hijri: "Hijri", qibla: "Qibla", degrees: "° from north",
  fajr: "Fajr", sunrise: "Sunrise", dhuhr: "Dhuhr", asrT: "Asr", maghrib: "Maghrib", isha: "Isha", placeNotFound: "Could not find that place. Try a nearby city.", locDenied: "Location permission was denied.", loadFailed: "Could not load. Please try again.",
  ramadanYear: "Hijri year", sehri: "Sehri ends", iftar: "Iftar", day: "Day", print: "Print", ramadanNote: "Based on the Umm al-Qura calendar. Confirm the start of Ramadan with your local moon-sighting authority.", today: "Today",
  convert: "Convert", gregorian: "Gregorian", toHijri: "Gregorian → Hijri", toGregorian: "Hijri → Gregorian", yearL: "Year", monthL: "Month", dayL: "Day", result: "Result", invalidDate: "That date does not exist.", weekday: "Day of week",
  // zakat wizard
  zkBasics: "Basics", zkCash: "Cash & savings", zkMetals: "Gold & silver", zkBusiness: "Business & investments", zkFarm: "Farming & mining", zkDebts: "Debts", zkResult: "Result",
  currency: "Currency", madhhab: "Madhhab", madhhabNone: "Not specified", nisabBasis: "Nisab based on", nisabAuto: "Auto (by madhhab)", silver: "Silver", gold: "Gold", goldPrice: "Gold price per gram", silverPrice: "Silver price per gram",
  pricesFrom: "Prices fetched", refresh: "Refresh", pricesFail: "Could not fetch current prices. Please enter today's price per gram.", hawl: "I have held this wealth for one full lunar year (hawl)",
  cash: "Cash in hand", bank: "Bank deposits", receivables: "Money owed to you (expected to be repaid)", goldG: "Gold you own (grams, not worn)", silverG: "Silver you own (grams, not worn)", jewelGold: "Gold jewelry for personal wear (grams)", jewelSilver: "Silver jewelry for personal wear (grams)", jewelryHanafi: "Counted for your madhhab (Hanafi).", jewelryOther: "Usually exempt for your madhhab, so not counted.", includeJewelry: "Count jewelry anyway",
  investments: "Shares, funds & investments", tradeGoods: "Business stock / goods for sale", property: "Property held for resale or trade (market value)", otherIncome: "Other savings or income", irrigated: "Harvest value: irrigated at a cost (5%)", rainfed: "Harvest value: rain-fed (10%)", mining: "Mining or treasure found (20%)", farmNote: "Optional. Crops and mining have their own rates and no holding year.",
  borrowed: "Loans you owe", dues: "Bills and dues payable now", expenses: "Necessary expenses due now", debtsNote: "Only debts due now are deducted.", back: "Back", next: "Next", calculate: "Calculate", startOver: "Start over", step: "Step",
  totalAssets: "Total zakatable assets", liabilitiesL: "Debts deducted", netWealth: "Net wealth", nisabUsed: "Nisab used", zakatDue: "Zakat due", onWealth: "On wealth (2.5%)", noZakat: "No zakat is due on this wealth.", dueTotal: "Total zakat due",
  "note.below-nisab": "Your net wealth is below the nisab, so no zakat is due on it.", "note.hawl-incomplete": "Zakat on this wealth becomes due once you have held it for a full lunar year.", "note.crops-nisab-not-checked": "Some schools require a minimum harvest (about 653 kg) before zakat is due; this cannot be checked from a money value.", "note.jafari-differs": "The Ja'fari school differs on several rules; please consult your marja'.",
  "item.cash": "Cash", "item.bankDeposits": "Bank deposits", "item.receivables": "Money owed to you", "item.investments": "Investments", "item.tradeGoods": "Business stock", "item.investmentProperties": "Property for trade", "item.gold": "Gold", "item.silver": "Silver", "item.jewelry": "Jewelry", "item.otherIncome": "Other savings",
  "other.irrigatedCrops": "Irrigated harvest", "other.rainFedCrops": "Rain-fed harvest", "other.miningOrTreasure": "Mining / treasure", disclaimer: "Educational estimate. Schools differ; please confirm with a qualified scholar.", copyShare: "Share result",
};
const bn: Dict = {
  prayerTitle: "নামাজের সময়", ramadanTitle: "রমজানের সময়সূচি", zakatTitle: "যাকাত ক্যালকুলেটর",
  place: "স্থান", placeHint: "শহর বা এলাকা, যেমন ঢাকা", find: "খুঁজুন", useGps: "আমার অবস্থান", usingPlace: "ব্যবহৃত", method: "গণনা পদ্ধতি", auto: "স্বয়ংক্রিয় (আপনার অঞ্চলের জন্য)",
  asr: "আসরের মাযহাব", asrAuto: "স্বয়ংক্রিয়", asrStandard: "সাধারণ (শাফিয়ী, মালিকি, হাম্বলি)", asrHanafi: "হানাফি", date: "তারিখ", hijri: "হিজরি", qibla: "কিবলা", degrees: "° উত্তর থেকে",
  fajr: "ফজর", sunrise: "সূর্যোদয়", dhuhr: "যোহর", asrT: "আসর", maghrib: "মাগরিব", isha: "ইশা", placeNotFound: "স্থানটি পাওয়া যায়নি। কাছের কোনো শহর লিখুন।", locDenied: "অবস্থানের অনুমতি দেওয়া হয়নি।", loadFailed: "লোড করা যায়নি। আবার চেষ্টা করুন।",
  ramadanYear: "হিজরি সাল", sehri: "সেহরি শেষ", iftar: "ইফতার", day: "দিন", print: "প্রিন্ট", ramadanNote: "উম্মুল কুরা ক্যালেন্ডার অনুযায়ী। রমজান শুরুর তারিখ আপনার স্থানীয় চাঁদ দেখা কমিটির সাথে নিশ্চিত করুন।", today: "আজ",
  convert: "রূপান্তর", gregorian: "ইংরেজি", toHijri: "ইংরেজি → হিজরি", toGregorian: "হিজরি → ইংরেজি", yearL: "সাল", monthL: "মাস", dayL: "দিন", result: "ফলাফল", invalidDate: "এই তারিখটি নেই।", weekday: "বার",
  zkBasics: "মৌলিক তথ্য", zkCash: "নগদ ও সঞ্চয়", zkMetals: "সোনা ও রূপা", zkBusiness: "ব্যবসা ও বিনিয়োগ", zkFarm: "কৃষি ও খনিজ", zkDebts: "ঋণ", zkResult: "ফলাফল",
  currency: "মুদ্রা", madhhab: "মাযহাব", madhhabNone: "নির্দিষ্ট নয়", nisabBasis: "নিসাবের ভিত্তি", nisabAuto: "স্বয়ংক্রিয় (মাযহাব অনুযায়ী)", silver: "রূপা", gold: "সোনা", goldPrice: "প্রতি গ্রাম সোনার দাম", silverPrice: "প্রতি গ্রাম রূপার দাম",
  pricesFrom: "দাম আনা হয়েছে", refresh: "রিফ্রেশ", pricesFail: "বর্তমান দাম আনা যায়নি। আজকের প্রতি গ্রামের দাম লিখুন।", hawl: "এই সম্পদ আমার কাছে পূর্ণ এক চান্দ্র বছর (হাওল) আছে",
  cash: "হাতে নগদ", bank: "ব্যাংকে জমা", receivables: "অন্যের কাছে পাওনা (ফেরত পাওয়ার আশা আছে)", goldG: "আপনার সোনা (গ্রাম, ব্যবহারের বাইরে)", silverG: "আপনার রূপা (গ্রাম, ব্যবহারের বাইরে)", jewelGold: "ব্যক্তিগত ব্যবহারের সোনার গহনা (গ্রাম)", jewelSilver: "ব্যক্তিগত ব্যবহারের রূপার গহনা (গ্রাম)", jewelryHanafi: "আপনার মাযহাব (হানাফি) অনুযায়ী ধরা হবে।", jewelryOther: "আপনার মাযহাবে সাধারণত যাকাত লাগে না, তাই ধরা হয়নি।", includeJewelry: "তবুও গহনা ধরুন",
  investments: "শেয়ার, ফান্ড ও বিনিয়োগ", tradeGoods: "ব্যবসার পণ্য / মজুত", property: "বিক্রি বা ব্যবসার জন্য রাখা সম্পত্তি (বাজারমূল্য)", otherIncome: "অন্যান্য সঞ্চয় বা আয়", irrigated: "ফসলের মূল্য: খরচ করে সেচ (৫%)", rainfed: "ফসলের মূল্য: বৃষ্টির পানিতে (১০%)", mining: "খনিজ বা প্রাপ্ত গুপ্তধন (২০%)", farmNote: "ঐচ্ছিক। ফসল ও খনিজের আলাদা হার এবং এতে এক বছর পূর্ণ হওয়ার শর্ত নেই।",
  borrowed: "আপনি যে ঋণ নিয়েছেন", dues: "এখনই পরিশোধযোগ্য বিল ও পাওনা", expenses: "এখনই প্রয়োজনীয় খরচ", debtsNote: "শুধু এখন পরিশোধযোগ্য ঋণ বাদ যাবে।", back: "পেছনে", next: "পরবর্তী", calculate: "হিসাব করুন", startOver: "আবার শুরু", step: "ধাপ",
  totalAssets: "যাকাতযোগ্য মোট সম্পদ", liabilitiesL: "বাদ দেওয়া ঋণ", netWealth: "নিট সম্পদ", nisabUsed: "ব্যবহৃত নিসাব", zakatDue: "প্রদেয় যাকাত", onWealth: "সম্পদের উপর (২.৫%)", noZakat: "এই সম্পদের উপর যাকাত ওয়াজিব নয়।", dueTotal: "মোট প্রদেয় যাকাত",
  "note.below-nisab": "আপনার নিট সম্পদ নিসাবের কম, তাই এর উপর যাকাত ওয়াজিব নয়।", "note.hawl-incomplete": "এই সম্পদ পূর্ণ এক চান্দ্র বছর আপনার কাছে থাকলে যাকাত ওয়াজিব হবে।", "note.crops-nisab-not-checked": "কিছু মাযহাবে যাকাতের জন্য ন্যূনতম ফসল (প্রায় ৬৫৩ কেজি) লাগে; টাকার অঙ্ক থেকে তা যাচাই করা যায় না।", "note.jafari-differs": "জাফরি মাযহাবে কয়েকটি বিধান ভিন্ন; আপনার মারজার পরামর্শ নিন।",
  "item.cash": "নগদ", "item.bankDeposits": "ব্যাংক জমা", "item.receivables": "পাওনা", "item.investments": "বিনিয়োগ", "item.tradeGoods": "ব্যবসার মজুত", "item.investmentProperties": "ব্যবসার সম্পত্তি", "item.gold": "সোনা", "item.silver": "রূপা", "item.jewelry": "গহনা", "item.otherIncome": "অন্যান্য সঞ্চয়",
  "other.irrigatedCrops": "সেচের ফসল", "other.rainFedCrops": "বৃষ্টিনির্ভর ফসল", "other.miningOrTreasure": "খনিজ / গুপ্তধন", disclaimer: "এটি শিক্ষামূলক আনুমানিক হিসাব। মাযহাবভেদে ভিন্নতা আছে; যোগ্য আলেমের সাথে নিশ্চিত করুন।", copyShare: "ফলাফল শেয়ার",
};
const ar: Dict = {
  prayerTitle: "أوقات الصلاة", ramadanTitle: "إمساكية رمضان", zakatTitle: "حاسبة الزكاة",
  place: "المكان", placeHint: "مدينة أو منطقة، مثل دكا", find: "بحث", useGps: "استخدم موقعي", usingPlace: "المستخدم", method: "طريقة الحساب", auto: "تلقائي (حسب منطقتك)",
  asr: "مذهب العصر", asrAuto: "تلقائي", asrStandard: "الجمهور (الشافعي والمالكي والحنبلي)", asrHanafi: "حنفي", date: "التاريخ", hijri: "هجري", qibla: "القبلة", degrees: "° من الشمال",
  fajr: "الفجر", sunrise: "الشروق", dhuhr: "الظهر", asrT: "العصر", maghrib: "المغرب", isha: "العشاء", placeNotFound: "تعذر العثور على المكان. جرّب مدينة قريبة.", locDenied: "تم رفض إذن الموقع.", loadFailed: "تعذر التحميل. حاول مرة أخرى.",
  ramadanYear: "السنة الهجرية", sehri: "انتهاء السحور", iftar: "الإفطار", day: "اليوم", print: "طباعة", ramadanNote: "بحسب تقويم أم القرى. تأكد من بداية رمضان لدى جهة رؤية الهلال في بلدك.", today: "اليوم",
  convert: "تحويل", gregorian: "ميلادي", toHijri: "ميلادي ← هجري", toGregorian: "هجري ← ميلادي", yearL: "السنة", monthL: "الشهر", dayL: "اليوم", result: "النتيجة", invalidDate: "هذا التاريخ غير موجود.", weekday: "اليوم",
  zkBasics: "الأساسيات", zkCash: "النقد والمدخرات", zkMetals: "الذهب والفضة", zkBusiness: "التجارة والاستثمار", zkFarm: "الزراعة والمعادن", zkDebts: "الديون", zkResult: "النتيجة",
  currency: "العملة", madhhab: "المذهب", madhhabNone: "غير محدد", nisabBasis: "أساس النصاب", nisabAuto: "تلقائي (حسب المذهب)", silver: "الفضة", gold: "الذهب", goldPrice: "سعر غرام الذهب", silverPrice: "سعر غرام الفضة",
  pricesFrom: "تم جلب الأسعار", refresh: "تحديث", pricesFail: "تعذر جلب الأسعار الحالية. أدخل سعر الغرام اليوم.", hawl: "مضى على هذا المال سنة قمرية كاملة (الحول)",
  cash: "نقد في اليد", bank: "ودائع بنكية", receivables: "ديون لك على الآخرين (يُرجى سدادها)", goldG: "ذهب تملكه (غرامات، غير ملبوس)", silverG: "فضة تملكها (غرامات، غير ملبوسة)", jewelGold: "حلي ذهب للاستعمال الشخصي (غرامات)", jewelSilver: "حلي فضة للاستعمال الشخصي (غرامات)", jewelryHanafi: "تُحسب في مذهبك (الحنفي).", jewelryOther: "غالباً لا زكاة فيها في مذهبك فلا تُحسب.", includeJewelry: "احسب الحلي على أي حال",
  investments: "أسهم وصناديق واستثمارات", tradeGoods: "بضائع تجارية", property: "عقارات للبيع أو التجارة (القيمة السوقية)", otherIncome: "مدخرات أو دخل آخر", irrigated: "قيمة الحصاد: سقي بتكلفة (5%)", rainfed: "قيمة الحصاد: بعلي (10%)", mining: "معادن أو ركاز (20%)", farmNote: "اختياري. للزروع والمعادن نسب خاصة ولا يُشترط الحول.",
  borrowed: "قروض عليك", dues: "فواتير ومستحقات حالّة", expenses: "نفقات ضرورية حالّة", debtsNote: "تُخصم الديون الحالّة فقط.", back: "رجوع", next: "التالي", calculate: "احسب", startOver: "ابدأ من جديد", step: "الخطوة",
  totalAssets: "إجمالي الأموال الزكوية", liabilitiesL: "الديون المخصومة", netWealth: "صافي المال", nisabUsed: "النصاب المعتمد", zakatDue: "الزكاة المستحقة", onWealth: "على المال (2.5%)", noZakat: "لا زكاة على هذا المال.", dueTotal: "إجمالي الزكاة",
  "note.below-nisab": "صافي مالك دون النصاب فلا زكاة عليه.", "note.hawl-incomplete": "تجب الزكاة على هذا المال إذا مضى عليه سنة قمرية كاملة.", "note.crops-nisab-not-checked": "يشترط بعض المذاهب حداً أدنى للحصاد (نحو 653 كغ)؛ ولا يمكن التحقق منه من القيمة المالية.", "note.jafari-differs": "المذهب الجعفري يختلف في عدة أحكام؛ يرجى مراجعة مرجعك.",
  "item.cash": "النقد", "item.bankDeposits": "الودائع", "item.receivables": "ديون لك", "item.investments": "الاستثمارات", "item.tradeGoods": "بضائع تجارية", "item.investmentProperties": "عقارات تجارية", "item.gold": "الذهب", "item.silver": "الفضة", "item.jewelry": "الحلي", "item.otherIncome": "مدخرات أخرى",
  "other.irrigatedCrops": "زروع مسقية", "other.rainFedCrops": "زروع بعلية", "other.miningOrTreasure": "معادن / ركاز", disclaimer: "تقدير تعليمي. تختلف المذاهب؛ يرجى التأكد من عالم مؤهل.", copyShare: "شارك النتيجة",
};
export const DICTS: Record<Locale, Dict> = { en, bn, ar };
export type TKey = keyof typeof en;
/** Translate a tools string; falls back to English, then the key. */
export const tt = (locale: Locale, key: string): string => DICTS[locale]?.[key] ?? en[key] ?? key;

/** Parse a number typed with Latin, Bengali or Arabic-Indic digits and thousands separators. Empty/invalid -> 0. */
export function parseAmount(s: string): number {
  const latin = s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  const n = Number(latin.replace(/[,\s৳$£€]/g, "").replace(/٫/g, "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
