// Interface text. Pass options.lang ('en' or 'ar') and override any label with options.labels.
export const LANGS = {
  en: {
    placeholder: 'Select…', search: 'Search…', noResults: 'No results found', loading: 'Loading…',
    loadError: 'Could not load results. Try again.', minChars: n => `Type at least ${n} ${n === 1 ? 'character' : 'characters'} to search`,
    create: q => `Add “${q}”`, remove: label => `Remove ${label}`, clear: 'Clear selection',
    maxReached: n => `You can choose up to ${n}`, moreResults: 'Keep typing to see more results',
    more: n => `+${n} more`, listbox: 'Options', selected: n => `${n} selected`,
  },
  ar: {
    placeholder: 'اختر…', search: 'ابحث…', noResults: 'لا توجد نتائج', loading: 'جارٍ التحميل…',
    loadError: 'تعذّر تحميل النتائج. حاول مرة أخرى.', minChars: n => `اكتب ${n} أحرف على الأقل للبحث`,
    create: q => `إضافة «${q}»`, remove: label => `إزالة ${label}`, clear: 'مسح الاختيار',
    maxReached: n => `يمكنك اختيار ${n} كحد أقصى`, moreResults: 'تابع الكتابة لرؤية المزيد من النتائج',
    more: n => `+${n} أخرى`, listbox: 'الخيارات', selected: n => `${n} محدد`,
  },
};

export function labelsFor(lang = 'en', overrides = {}) {
  return { ...LANGS.en, ...(LANGS[lang] || {}), ...overrides };
}
