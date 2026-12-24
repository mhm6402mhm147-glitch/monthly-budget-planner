export const languages = {en:'English',fr:'Français',es:'Español',nl:'Nederlands',de:'Deutsch',it:'Italiano',pt:'Português',ar:'العربية','zh-Hans':'简体中文',hi:'हिन्दी',ur:'اردو'} as const;
export type Language = keyof typeof languages;
const translationOrder=Object.keys(languages).slice(1);
const updatedLabels: Record<string, Partial<Record<Language, string>>> = {
  "No results": {"ar": "لا توجد نتائج", "ur": "کوئی نتائج نہیں"},
  "Add new category": {"ar": "إضافة فئة جديدة", "ur": "نیا زمرہ شامل کریں"},
  "New category name": {"ar": "اسم الفئة الجديدة", "ur": "نئے زمرے کا نام"},
  "Save category": {"ar": "حفظ الفئة", "ur": "زمرہ محفوظ کریں"},
  "Save or cancel the new category first.": {"ar": "احفظ الفئة الجديدة أو ألغها أولاً.", "ur": "پہلے نیا زمرہ محفوظ کریں یا منسوخ کریں۔"},
  "Debt owed": {"ur": "واجب الادا رقم"},
  "Monthly cash-flow shortfall": {"ur": "ماہانہ نقدی کی کمی"},
  "Managed in its source section": {"ur": "متعلقہ سیکشن سے ترمیم کریں"},
  "Monthly target plan": {"ur": "ماہانہ اہداف کا منصوبہ"},
  "Target month": {"ur": "ہدف کا مہینہ"},
  "Target month (YYYY-MM)": {"ur": "ہدف کا مہینہ (سال-مہینہ)"},
  "Save this month": {"ur": "اس مہینے کی بچت"},
  "Pay this month": {"ur": "اس مہینے کی ادائیگی"},
  "Plan shortfall": {"ur": "منصوبے میں کمی"},
  "Net after targets": {"ur": "اہداف کے بعد باقی رقم"},
  "Oldest quote": {"ur": "سب سے پرانی محفوظ شرح"},
  "Convert every amount in this profile?": {"ur": "کیا اس پروفائل کی تمام رقوم کو نئی کرنسی میں تبدیل کیا جائے؟"},
  "Exchange rate unavailable": {"ur": "شرحِ مبادلہ دستیاب نہیں"},
  "Conversion failed": {"ur": "تبدیلی ناکام رہی"},
  "No downloaded exchange rate is available for this currency pair. Refresh rates before converting.": {"ur": "ان کرنسیوں کی محفوظ شرح دستیاب نہیں۔ تبدیل کرنے سے پہلے شرح تازہ کریں۔"},
  "New entries use the profile currency. Changing it here converts stored amounts after confirmation.": {"ur": "نئے اندراجات پروفائل کی کرنسی میں ہوتے ہیں۔ یہاں کرنسی بدلنے پر تصدیق کے بعد محفوظ رقوم بھی تبدیل ہوں گی۔"},
  "Taxable amount": {"ur": "قابلِ ٹیکس رقم"},
  "Applicable rate": {"ur": "قابلِ اطلاق شرح"},
  "Estimated tax": {"ur": "تخمینی ٹیکس"},
  "Total including tax": {"ur": "ٹیکس سمیت کل رقم"},
  "Estimate tax": {"ur": "ٹیکس کا تخمینہ"},
  "Active profile": {
    "ar": "الملف النشط",
    "ur": "فعال پروفائل"
  },
  "Profiles": {
    "ar": "الملفات الشخصية",
    "ur": "پروفائلز"
  },
  "Profile name": {
    "ar": "اسم الملف",
    "ur": "پروفائل کا نام"
  },
  "Profile type": {
    "ar": "نوع الملف",
    "ur": "پروفائل کی قسم"
  },
  "Profile currency": {
    "ar": "عملة الملف",
    "ur": "پروفائل کی کرنسی"
  },
  "Create profile": {
    "ar": "إنشاء ملف",
    "ur": "پروفائل بنائیں"
  },
  "Create my profile": {
    "ar": "إنشاء ملفي",
    "ur": "میرا پروفائل بنائیں"
  },
  "Edit profile": {
    "ar": "تعديل الملف",
    "ur": "پروفائل میں ترمیم"
  },
  "Save profile": {
    "ar": "حفظ الملف",
    "ur": "پروفائل محفوظ کریں"
  },
  "Country": {
    "ar": "الدولة",
    "ur": "ملک"
  },
  "State or province": {
    "ar": "الولاية أو المقاطعة",
    "ur": "ریاست یا صوبہ"
  },
  "Name your profile": {
    "ar": "سمِّ ملفك",
    "ur": "اپنے پروفائل کا نام رکھیں"
  },
  "Choose a profile type": {
    "ar": "اختر نوع الملف",
    "ur": "پروفائل کی قسم منتخب کریں"
  },
  "Choose your country": {
    "ar": "اختر دولتك",
    "ur": "اپنا ملک منتخب کریں"
  },
  "Choose your state or province": {
    "ar": "اختر الولاية أو المقاطعة",
    "ur": "اپنی ریاست یا صوبہ منتخب کریں"
  },
  "Choose your profile currency": {
    "ar": "اختر عملة الملف",
    "ur": "پروفائل کی کرنسی منتخب کریں"
  },
  "Choose your language": {
    "ar": "اختر لغتك",
    "ur": "اپنی زبان منتخب کریں"
  },
  "Choose your colors": {
    "ar": "اختر ألوانك",
    "ur": "اپنے رنگ منتخب کریں"
  },
  "Explore the demo": {
    "ar": "استكشف العرض التجريبي",
    "ur": "نمونہ دیکھیں"
  },
  "Open full demo": {
    "ar": "افتح العرض الكامل",
    "ur": "مکمل نمونہ کھولیں"
  },
  "The demo is a separate USD profile. You can return to it from the profile selector.": {
    "ar": "العرض التجريبي ملف مستقل بالدولار. يمكنك الرجوع إليه من قائمة الملفات.",
    "ur": "نمونہ ایک الگ ڈالر پروفائل ہے۔ آپ اسے پروفائل کی فہرست سے دوبارہ کھول سکتے ہیں۔"
  },
  "Continue": {
    "ar": "متابعة",
    "ur": "جاری رکھیں"
  },
  "Back": {
    "ar": "رجوع",
    "ur": "واپس"
  },
  "Step": {
    "ar": "خطوة",
    "ur": "مرحلہ"
  },
  "Files": {
    "ar": "الملفات",
    "ur": "فائلیں"
  },
  "Import JSON or CSV": {
    "ar": "استيراد ملف JSON أو CSV",
    "ur": "JSON یا CSV درآمد کریں"
  },
  "Export JSON": {
    "ar": "تصدير JSON",
    "ur": "JSON برآمد کریں"
  },
  "Export CSV": {
    "ar": "تصدير CSV",
    "ur": "CSV برآمد کریں"
  },
  "Color scheme": {
    "ar": "نظام الألوان",
    "ur": "رنگوں کی ترتیب"
  },
  "Preset colors": {
    "ar": "ألوان جاهزة",
    "ur": "تیار رنگ"
  },
  "Choose colors": {
    "ar": "اختر الألوان",
    "ur": "رنگ منتخب کریں"
  },
  "Customize a section": {
    "ar": "تخصيص قسم",
    "ur": "سیکشن تبدیل کریں"
  },
  "Custom section colors": {
    "ar": "ألوان مخصصة للأقسام",
    "ur": "سیکشن کے حسبِ پسند رنگ"
  },
  "Section color": {
    "ar": "لون القسم",
    "ur": "سیکشن کا رنگ"
  },
  "Tax references": {
    "ar": "المراجع الضريبية",
    "ur": "ٹیکس کے حوالے"
  },
  "Tax and accountancy": {
    "ar": "الضرائب والمحاسبة",
    "ur": "ٹیکس اور اکاؤنٹنسی"
  },
  "Regional tax and filings": {
    "ar": "الضرائب والإقرارات الإقليمية",
    "ur": "علاقائی ٹیکس اور گوشوارے"
  },
  "Local rates and evidence": {
    "ar": "المعدلات المحلية والمستندات",
    "ur": "مقامی شرحیں اور دستاویزات"
  },
  "Live rates": {
    "ar": "المعدلات الحالية",
    "ur": "تازہ شرحیں"
  },
  "Showing cached rates": {
    "ar": "عرض المعدلات المحفوظة",
    "ur": "محفوظ شرحیں دکھائی جا رہی ہیں"
  },
  "Checking published rates…": {
    "ar": "جاري التحقق من المعدلات المنشورة…",
    "ur": "شائع شدہ شرحیں چیک کی جا رہی ہیں…"
  },
  "Automatic rates unavailable for this jurisdiction.": {
    "ar": "لا تتوفر معدلات تلقائية لهذه المنطقة.",
    "ur": "اس علاقے کے لیے خودکار شرحیں دستیاب نہیں ہیں۔"
  },
  "Source": {
    "ar": "المصدر",
    "ur": "ماخذ"
  },
  "Records": {
    "ar": "السجلات",
    "ur": "ریکارڈز"
  },
  "Record": {
    "ar": "سجل",
    "ur": "ریکارڈ"
  },
  "Add record": {
    "ar": "إضافة سجل",
    "ur": "ریکارڈ شامل کریں"
  },
  "Notes": {
    "ar": "ملاحظات",
    "ur": "نوٹس"
  },
  "In progress": {
    "ar": "قيد التنفيذ",
    "ur": "جاری"
  },
  "Completed": {
    "ar": "مكتمل",
    "ur": "مکمل"
  },
  "Personal": {
    "ar": "شخصي",
    "ur": "ذاتی"
  },
  "Business": {
    "ar": "أعمال",
    "ur": "کاروبار"
  },
  "Freelancer": {
    "ar": "عمل مستقل",
    "ur": "فری لانسر"
  },
  "Student": {
    "ar": "طالب",
    "ur": "طالب علم"
  },
  "Household/Family": {
    "ar": "الأسرة",
    "ur": "گھریلو اور خاندانی"
  },
  "Taxes & Accountancy": {
    "ar": "الضرائب والمحاسبة",
    "ur": "ٹیکس اور اکاؤنٹنسی"
  },
  "Create fresh demo": {
    "ar": "إنشاء عرض تجريبي جديد",
    "ur": "نیا نمونہ بنائیں"
  }
};
const translations: Record<string, readonly string[]> = {
  "Rates by ExchangeRate-API": ["Taux par ExchangeRate-API","Tipos de cambio de ExchangeRate-API","Koersen van ExchangeRate-API","Wechselkurse von ExchangeRate-API","Tassi di ExchangeRate-API","Taxas da ExchangeRate-API","أسعار من ExchangeRate-API","汇率由 ExchangeRate-API 提供","ExchangeRate-API की दरें","ExchangeRate-API کے نرخ"],
  "Save {first} in week 1, {second} in week 2, and increase by {first} each week": ["Épargnez {first} la première semaine, {second} la deuxième, puis {first} de plus chaque semaine", "Ahorra {first} la primera semana, {second} la segunda y aumenta {first} cada semana", "Spaar {first} in week 1, {second} in week 2 en elke week {first} meer", "Spare {first} in Woche 1, {second} in Woche 2 und jede Woche {first} mehr", "Risparmia {first} nella prima settimana, {second} nella seconda e aumenta di {first} a settimana", "Poupe {first} na primeira semana, {second} na segunda e aumente {first} por semana", "ادّخر {first} في الأسبوع الأول و{second} في الثاني، ثم زد المبلغ {first} كل أسبوع", "第 1 周存 {first}，第 2 周存 {second}，之后每周增加 {first}", "पहले सप्ताह {first}, दूसरे में {second} बचाएँ और हर सप्ताह {first} बढ़ाएँ", "پہلے ہفتے {first}، دوسرے میں {second} بچائیں اور ہر ہفتے {first} بڑھائیں"],
  "Enter a valid amount in {currency}.": ["Saisissez un montant valide en {currency}.", "Introduce un importe válido en {currency}.", "Voer een geldig bedrag in {currency} in.", "Gib einen gültigen Betrag in {currency} ein.", "Inserisci un importo valido in {currency}.", "Introduza um valor válido em {currency}.", "أدخل مبلغًا صالحًا بعملة {currency}.", "请输入有效的 {currency} 金额。", "{currency} में मान्य राशि दर्ज करें।", "{currency} میں درست رقم درج کریں۔"],
  "Refresh available at {time}": ["Actualisation disponible à {time}", "Actualización disponible a las {time}", "Vernieuwen mogelijk om {time}", "Aktualisierung ab {time} möglich", "Aggiornamento disponibile alle {time}", "Atualização disponível às {time}", "التحديث متاح في {time}", "{time} 后可刷新", "{time} पर रीफ़्रेश उपलब्ध होगा", "{time} پر تازہ کیا جا سکے گا"],
  "Last update: {time}": ["Dernière mise à jour : {time}", "Última actualización: {time}", "Laatst bijgewerkt: {time}", "Letzte Aktualisierung: {time}", "Ultimo aggiornamento: {time}", "Última atualização: {time}", "آخر تحديث: {time}", "上次更新：{time}", "अंतिम अपडेट: {time}", "آخری اپ ڈیٹ: {time}"],
  "Fixed fallback rate": ["Taux fixe de secours", "Tipo fijo de respaldo", "Vaste terugvalkoers", "Fester Ersatzkurs", "Tasso fisso di riserva", "Taxa fixa de recurso", "سعر ثابت احتياطي", "固定备用汇率", "निश्चित वैकल्पिक दर", "مقررہ متبادل شرح"],
  "Rate source: {source}": ["Source des taux : {source}", "Fuente del tipo de cambio: {source}", "Koersbron: {source}", "Wechselkursquelle: {source}", "Fonte del tasso: {source}", "Fonte da taxa: {source}", "مصدر سعر الصرف: {source}", "汇率来源：{source}", "दर का स्रोत: {source}", "شرح کا ذریعہ: {source}"],
  "Refresh": ["Actualiser", "Actualizar", "Vernieuwen", "Aktualisieren", "Aggiorna", "Atualizar", "تحديث", "刷新", "रीफ़्रेश करें", "تازہ کریں"],
  "Offline — showing last / fixed rates": ["Hors ligne — derniers taux ou taux fixes affichés", "Sin conexión — se muestran los últimos tipos o los fijos", "Offline — laatst bekende of vaste koersen", "Offline — letzte oder feste Wechselkurse werden angezeigt", "Offline — vengono mostrati gli ultimi tassi o quelli fissi", "Offline — a mostrar as últimas taxas ou taxas fixas", "غير متصل — عرض آخر الأسعار أو الأسعار الثابتة", "离线 — 显示上次汇率或固定汇率", "ऑफ़लाइन — पिछली या निश्चित दरें दिखाई जा रही हैं", "آف لائن — آخری یا مقررہ نرخ دکھائے جا رہے ہیں"],
  "Live rates updated {time}": ["Taux en direct mis à jour à {time}", "Tipos de cambio en directo actualizados a las {time}", "Livekoersen bijgewerkt om {time}", "Live-Wechselkurse aktualisiert um {time}", "Tassi aggiornati alle {time}", "Taxas em tempo real atualizadas às {time}", "تم تحديث أسعار الصرف المباشرة في {time}", "实时汇率更新于 {time}", "लाइव दरें {time} पर अपडेट हुईं", "لائیو نرخ {time} پر اپ ڈیٹ ہوئے"],
  "Fetching live rates…": ["Récupération des taux en direct…", "Consultando tipos de cambio en directo…", "Livekoersen ophalen…", "Live-Wechselkurse werden geladen…", "Caricamento dei tassi aggiornati…", "A obter taxas em tempo real…", "جارٍ جلب أسعار الصرف المباشرة…", "正在获取实时汇率…", "लाइव दरें प्राप्त हो रही हैं…", "لائیو نرخ حاصل کیے جا رہے ہیں…"],
  "Amounts are saved in USD. Currency changes affect display and entry only.": ["Les montants sont enregistrés en USD. La devise choisie s’applique à l’affichage et à la saisie.", "Los importes se guardan en USD. La moneda seleccionada se usa para mostrar e introducir importes.", "Bedragen worden in USD opgeslagen. De gekozen valuta geldt voor weergave en invoer.", "Beträge werden in USD gespeichert. Die gewählte Währung gilt für Anzeige und Eingabe.", "Gli importi sono salvati in USD. La valuta scelta vale per visualizzazione e inserimento.", "Os valores são guardados em USD. A moeda selecionada aplica-se à apresentação e introdução.", "تُحفظ المبالغ بالدولار الأمريكي. تُستخدم العملة المختارة للعرض والإدخال.", "金额以美元保存。所选货币用于显示和输入。", "राशियाँ USD में सहेजी जाती हैं। चुनी हुई मुद्रा प्रदर्शन और प्रविष्टि पर लागू होती है।", "رقوم امریکی ڈالر میں محفوظ ہوتی ہیں۔ منتخب کرنسی دکھانے اور درج کرنے کے لیے ہے۔"],
  "Display currency": ["Devise d’affichage", "Moneda de visualización", "Weergavevaluta", "Anzeigewährung", "Valuta di visualizzazione", "Moeda de apresentação", "عملة العرض", "显示货币", "प्रदर्शन मुद्रा", "ظاہری کرنسی"],
  "Currency": ["Devise", "Moneda", "Valuta", "Währung", "Valuta", "Moeda", "العملة", "货币", "मुद्रा", "کرنسی"],
  "Complete the required fields.": ["Remplissez les champs obligatoires.", "Completa los campos obligatorios.", "Vul de verplichte velden in.", "Fülle die Pflichtfelder aus.", "Compila i campi obbligatori.", "Preencha os campos obrigatórios.", "أكمل الحقول المطلوبة.", "请填写必填字段。", "ज़रूरी फ़ील्ड भरें।", "ضروری خانے پُر کریں۔"],
  "Allocations exceed take-home pay.": ["Les montants affectés dépassent le salaire net.", "Las asignaciones superan el sueldo neto.", "De toewijzingen zijn hoger dan het nettoloon.", "Die Zuweisungen übersteigen das Nettogehalt.", "Gli importi assegnati superano lo stipendio netto.", "Os montantes atribuídos excedem o salário líquido.", "تتجاوز المبالغ المخصصة صافي الراتب.", "分配金额超过实发工资。", "आवंटन शुद्ध वेतन से अधिक है।", "مختص رقم خالص تنخواہ سے زیادہ ہے۔"],
  "Paycheck plans are forecasts. Record actual income in Transactions.": ["Les plans de paie sont des prévisions. Saisissez les revenus réels dans Transactions.", "Los planes son previsiones. Registra los ingresos reales en Transacciones.", "Salarisplannen zijn prognoses. Registreer werkelijke inkomsten bij Transacties.", "Gehaltspläne sind Prognosen. Erfasse tatsächliche Einnahmen unter Transaktionen.", "I piani sono previsioni. Registra le entrate effettive nei Movimenti.", "Os planos são previsões. Registe o rendimento real em Transações.", "خطط الرواتب تقديرية. سجّل الدخل الفعلي في المعاملات.", "工资计划是预测值。请在交易中记录实际收入。", "वेतन योजनाएँ अनुमान हैं। वास्तविक आय लेन-देन में दर्ज करें।", "تنخواہ کے منصوبے تخمینی ہیں۔ اصل آمدنی لین دین میں درج کریں۔"],
  "Other spending ($)": ["Autres dépenses ($)", "Otros gastos ($)", "Overige uitgaven ($)", "Sonstige Ausgaben ($)", "Altre spese ($)", "Outras despesas ($)", "مصروفات أخرى ($)", "其他开支（美元）", "अन्य खर्च ($)", "دیگر اخراجات ($)"],
  "Savings ($)": ["Épargne ($)", "Ahorro ($)", "Spaargeld ($)", "Ersparnisse ($)", "Risparmi ($)", "Poupança ($)", "المدخرات ($)", "储蓄（美元）", "बचत ($)", "بچت ($)"],
  "Essentials ($)": ["Essentiels ($)", "Gastos básicos ($)", "Vaste lasten ($)", "Grundbedarf ($)", "Spese essenziali ($)", "Despesas essenciais ($)", "الأساسيات ($)", "必要开支（美元）", "ज़रूरी खर्च ($)", "ضروری اخراجات ($)"],
  "Take-home pay ($)": ["Salaire net ($)", "Sueldo neto ($)", "Nettoloon ($)", "Nettogehalt ($)", "Stipendio netto ($)", "Salário líquido ($)", "صافي الراتب ($)", "实发工资（美元）", "शुद्ध वेतन ($)", "خالص تنخواہ ($)"],
  "Other spending": ["Autres dépenses", "Otros gastos", "Overige uitgaven", "Sonstige Ausgaben", "Altre spese", "Outras despesas", "مصروفات أخرى", "其他开支", "अन्य खर्च", "دیگر اخراجات"],
  "Savings": ["Épargne", "Ahorro", "Spaargeld", "Ersparnisse", "Risparmi", "Poupança", "المدخرات", "储蓄", "बचत", "بچت"],
  "Essentials": ["Essentiels", "Gastos básicos", "Vaste lasten", "Grundbedarf", "Spese essenziali", "Despesas essenciais", "الأساسيات", "必要开支", "ज़रूरी खर्च", "ضروری اخراجات"],
  "Take-home pay": ["Salaire net", "Sueldo neto", "Nettoloon", "Nettogehalt", "Stipendio netto", "Salário líquido", "صافي الراتب", "实发工资", "शुद्ध वेतन", "خالص تنخواہ"],
  "Paycheck allocations": ["Répartition des paies", "Asignación de nóminas", "Salarisverdeling", "Gehaltsaufteilung", "Ripartizione degli stipendi", "Distribuição de salários", "توزيع الرواتب", "工资分配", "वेतन आवंटन", "تنخواہ کی تقسیم"],
  "Unallocated": ["Non affecté", "Sin asignar", "Niet toegewezen", "Nicht zugewiesen", "Non assegnato", "Por afetar", "غير مخصص", "未分配", "अनावंटित", "غیر مختص"],
  "Allocated": ["Affecté", "Asignado", "Toegewezen", "Zugewiesen", "Assegnato", "Afetado", "المخصص", "已分配", "आवंटित", "مختص"],
  "Expected pay": ["Paie prévue", "Ingresos previstos", "Verwacht salaris", "Erwartetes Gehalt", "Stipendio previsto", "Salário previsto", "الراتب المتوقع", "预计工资", "अपेक्षित वेतन", "متوقع تنخواہ"],
  "Plan how to allocate each paycheck.": ["Planifiez la répartition de chaque paie.", "Planifica cómo repartir cada nómina.", "Plan hoe je elk salaris verdeelt.", "Plane die Aufteilung jeder Gehaltszahlung.", "Pianifica come ripartire ogni stipendio.", "Planeie como distribuir cada salário.", "خطط لتوزيع كل دفعة راتب.", "规划每笔工资的分配。", "हर वेतन की राशि बाँटने की योजना बनाएँ।", "ہر تنخواہ کی تقسیم کا منصوبہ بنائیں۔"],
  "Paycheck": ["Paie", "Nómina", "Salaris", "Gehalt", "Stipendio", "Salário", "راتب", "工资", "वेतन", "تنخواہ"],
  "Paycheck Planner": ["Planificateur de paie", "Planificador de nómina", "Salarisplanner", "Gehaltsplaner", "Pianificatore dello stipendio", "Planeador de salários", "مخطط الراتب", "工资规划", "वेतन प्लानर", "تنخواہ پلانر"],
  "Monthly Budget Planner":["Planificateur de budget mensuel","Planificador de presupuesto mensual","Maandbudgetplanner","Monatsbudgetplaner","Pianificatore del budget mensile","Planeador do orçamento mensal","مخطط الميزانية الشهرية","月度预算规划器","मासिक बजट प्लानर","ماہانہ بجٹ پلانر"],
  "Dashboard":["Tableau de bord","Panel","Overzicht","Übersicht","Panoramica","Painel","لوحة المعلومات","总览","डैशबोर्ड","ڈیش بورڈ"],
  "Transactions":["Transactions","Transacciones","Transacties","Transaktionen","Movimenti","Transações","المعاملات","交易","लेन-देन","لین دین"],
  "Settings":["Paramètres","Ajustes","Instellingen","Einstellungen","Impostazioni","Definições","الإعدادات","设置","सेटिंग्स","ترتیبات"],
  "Remaining Budget":["Budget restant","Presupuesto restante","Resterend budget","Restbudget","Budget residuo","Orçamento restante","الميزانية المتبقية","剩余预算","शेष बजट","باقی بجٹ"],
  "More sections":["Autres sections","Más secciones","Meer onderdelen","Weitere Bereiche","Altre sezioni","Mais secções","أقسام أخرى","更多功能","और अनुभाग","مزید سیکشنز"],
  "Planner sections":["Sections du planificateur","Secciones del planificador","Planneronderdelen","Planerbereiche","Sezioni del pianificatore","Secções do planeador","أقسام المخطط","规划器功能","प्लानर के अनुभाग","پلانر کے سیکشنز"],
  "Planner content":["Contenu du planificateur","Contenido del planificador","Plannerinhoud","Planerinhalt","Contenuto del pianificatore","Conteúdo do planeador","محتوى المخطط","规划器内容","प्लानर की सामग्री","پلانر کا مواد"],
  "Budget month":["Mois du budget","Mes del presupuesto","Budgetmaand","Budgetmonat","Mese del budget","Mês do orçamento","شهر الميزانية","预算月份","बजट माह","بجٹ کا مہینہ"],
  "Monthly Budget":["Budget mensuel","Presupuesto mensual","Maandbudget","Monatsbudget","Budget mensile","Orçamento mensal","الميزانية الشهرية","月度预算","मासिक बजट","ماہانہ بجٹ"],
  "Bills Tracker":["Suivi des factures","Control de facturas","Rekeningen","Rechnungen","Scadenze","Controlo de contas","متابعة الفواتير","账单管理","बिल ट्रैकर","بل ٹریکر"],
  "Subscriptions":["Abonnements","Suscripciones","Abonnementen","Abonnements","Abbonamenti","Subscrições","الاشتراكات","订阅","सब्सक्रिप्शन","سبسکرپشنز"],
  "Debt Payoff":["Remboursement des dettes","Pago de deudas","Schulden aflossen","Schuldentilgung","Rimborso debiti","Pagamento de dívidas","سداد الديون","债务偿还","ऋण चुकौती","قرض کی ادائیگی"],
  "Savings Goals":["Objectifs d’épargne","Metas de ahorro","Spaardoelen","Sparziele","Obiettivi di risparmio","Metas de poupança","أهداف الادخار","储蓄目标","बचत लक्ष्य","بچت کے اہداف"],
  "52-Week Challenge":["Défi de 52 semaines","Reto de 52 semanas","52-wekenuitdaging","52-Wochen-Challenge","Sfida di 52 settimane","Desafio de 52 semanas","تحدي 52 أسبوعًا","52 周挑战","52 सप्ताह की चुनौती","52 ہفتوں کا چیلنج"],
  "52-Week Savings Challenge":["Défi d’épargne de 52 semaines","Reto de ahorro de 52 semanas","52-weken-spaaruitdaging","52-Wochen-Sparchallenge","Sfida di risparmio di 52 settimane","Desafio de poupança de 52 semanas","تحدي الادخار لمدة 52 أسبوعًا","52 周储蓄挑战","52 सप्ताह की बचत चुनौती","52 ہفتوں کی بچت کا چیلنج"],
  "Net Worth":["Patrimoine net","Patrimonio neto","Nettovermogen","Nettovermögen","Patrimonio netto","Património líquido","صافي الثروة","净资产","कुल निवल संपत्ति","خالص مالیت"],
  "Language":["Langue","Idioma","Taal","Sprache","Lingua","Idioma","اللغة","语言","भाषा","زبان"],
  "Saved in this browser":["Enregistré dans ce navigateur","Guardado en este navegador","Opgeslagen in deze browser","In diesem Browser gespeichert","Salvato in questo browser","Guardado neste navegador","محفوظ في هذا المتصفح","已保存在此浏览器","इस ब्राउज़र में सहेजा गया","اس براؤزر میں محفوظ"],
  "Browser storage could not be read":["Stockage du navigateur illisible","No se pudo leer el almacenamiento","Browseropslag kon niet worden gelezen","Browserspeicher konnte nicht gelesen werden","Impossibile leggere la memoria del browser","Não foi possível ler o armazenamento","تعذرت قراءة بيانات المتصفح","无法读取浏览器存储","ब्राउज़र का संग्रहण पढ़ा नहीं जा सका","براؤزر کا ذخیرہ نہیں پڑھا جا سکا"],
  "Storage unavailable. Changes are temporary.":["Stockage indisponible. Les modifications sont temporaires.","Almacenamiento no disponible. Los cambios son temporales.","Opslag niet beschikbaar. Wijzigingen zijn tijdelijk.","Speicher nicht verfügbar. Änderungen sind vorübergehend.","Memoria non disponibile. Le modifiche sono temporanee.","Armazenamento indisponível. As alterações são temporárias.","التخزين غير متاح. التغييرات مؤقتة.","存储不可用。更改仅临时生效。","संग्रहण उपलब्ध नहीं है। बदलाव अस्थायी हैं।","ذخیرہ دستیاب نہیں۔ تبدیلیاں عارضی ہیں۔"],
  "Budget overview":["Aperçu du budget","Resumen del presupuesto","Budgetoverzicht","Budgetübersicht","Riepilogo del budget","Resumo do orçamento","نظرة عامة على الميزانية","预算概览","बजट का सारांश","بجٹ کا جائزہ"],
  "Track your cash flow, bills, and savings in one place.":["Suivez vos flux, factures et économies au même endroit.","Consulta tus flujos, facturas y ahorros en un solo lugar.","Volg je geldstromen, rekeningen en spaargeld op één plek.","Behalte Geldflüsse, Rechnungen und Ersparnisse im Blick.","Controlla flussi di cassa, bollette e risparmi in un unico posto.","Acompanhe fluxos, contas e poupanças num só lugar.","تابع التدفقات النقدية والفواتير والمدخرات في مكان واحد.","集中管理现金流、账单和储蓄。","नकदी प्रवाह, बिल और बचत एक ही जगह देखें।","نقدی کی آمد و رفت، بل اور بچت ایک جگہ دیکھیں۔"],
  "Income":["Revenus","Ingresos","Inkomsten","Einnahmen","Entrate","Receitas","الدخل","收入","आय","آمدنی"],
  "Expenses":["Dépenses","Gastos","Uitgaven","Ausgaben","Uscite","Despesas","المصروفات","支出","खर्च","اخراجات"],
  "Expense":["Dépense","Gasto","Uitgave","Ausgabe","Uscita","Despesa","مصروف","支出","खर्च","خرچ"],
  "Net":["Solde net","Saldo neto","Netto","Netto","Saldo netto","Saldo líquido","الصافي","结余","शुद्ध राशि","خالص رقم"],
  "Savings rate":["Taux d’épargne","Tasa de ahorro","Spaarpercentage","Sparquote","Tasso di risparmio","Taxa de poupança","معدل الادخار","储蓄率","बचत दर","بچت کی شرح"],
  "Net ÷ income":["Solde net ÷ revenus","Saldo neto ÷ ingresos","Netto ÷ inkomsten","Netto ÷ Einnahmen","Saldo netto ÷ entrate","Saldo líquido ÷ receitas","الصافي ÷ الدخل","结余 ÷ 收入","शुद्ध राशि ÷ आय","خالص رقم ÷ آمدنی"],
  "Monthly cash flow":["Flux de trésorerie mensuel","Flujo de caja mensual","Maandelijkse geldstroom","Monatlicher Geldfluss","Flusso di cassa mensile","Fluxo de caixa mensal","التدفق النقدي الشهري","月度现金流","मासिक नकदी प्रवाह","ماہانہ نقدی کی آمد و رفت"],
  "Spending by category":["Dépenses par catégorie","Gastos por categoría","Uitgaven per categorie","Ausgaben nach Kategorie","Spesa per categoria","Despesas por categoria","الإنفاق حسب الفئة","分类支出","श्रेणी के अनुसार खर्च","زمرے کے لحاظ سے اخراجات"],
  "View budget":["Voir le budget","Ver presupuesto","Bekijk budget","Budget ansehen","Vedi budget","Ver orçamento","عرض الميزانية","查看预算","बजट देखें","بجٹ دیکھیں"],
  "Upcoming bills":["Factures à venir","Próximas facturas","Komende rekeningen","Anstehende Rechnungen","Prossime scadenze","Contas a vencer","الفواتير القادمة","即将到期的账单","आगामी बिल","آنے والے بل"],
  "View bills":["Voir les factures","Ver facturas","Bekijk rekeningen","Rechnungen ansehen","Vedi scadenze","Ver contas","عرض الفواتير","查看账单","बिल देखें","بل دیکھیں"],
  "Recent transactions":["Transactions récentes","Transacciones recientes","Recente transacties","Letzte Transaktionen","Movimenti recenti","Transações recentes","المعاملات الأخيرة","最近交易","हाल के लेन-देन","حالیہ لین دین"],
  "View all":["Tout voir","Ver todo","Alles bekijken","Alle ansehen","Vedi tutto","Ver tudo","عرض الكل","查看全部","सभी देखें","سب دیکھیں"],
  "Per month":["Par mois","Al mes","Per maand","Pro Monat","Al mese","Por mês","شهريًا","每月","प्रति माह","فی مہینہ"],
  "Debt remaining":["Dette restante","Deuda pendiente","Resterende schuld","Restschuld","Debito residuo","Dívida restante","الديون المتبقية","剩余债务","शेष ऋण","باقی قرض"],
  "Assets less liabilities":["Actifs moins passifs","Activos menos pasivos","Bezittingen min schulden","Vermögen abzüglich Verbindlichkeiten","Attività meno passività","Ativos menos passivos","الأصول ناقص الالتزامات","资产减负债","संपत्ति घटा देनदारियाँ","اثاثے منفی واجبات"],
  "of {total}":["sur {total}","de {total}","van {total}","von {total}","su {total}","de {total}","من {total}","目标 {total}","{total} में से","{total} میں سے"],
  "No entries yet.":["Aucune entrée pour le moment.","Todavía no hay registros.","Nog geen vermeldingen.","Noch keine Einträge.","Nessuna voce per ora.","Ainda sem registos.","لا توجد سجلات بعد.","暂无记录。","अभी कोई प्रविष्टि नहीं है।","ابھی کوئی اندراج نہیں ہے۔"],
  "Record an expense to see the category breakdown.":["Saisissez une dépense pour voir la répartition.","Registra un gasto para ver el desglose.","Voeg een uitgave toe om de verdeling te zien.","Buche eine Ausgabe für die Aufschlüsselung.","Registra una spesa per vedere il dettaglio.","Registe uma despesa para ver a distribuição.","سجّل مصروفًا لعرض التوزيع حسب الفئة.","记录一笔支出即可查看分类明细。","श्रेणीवार विवरण देखने के लिए खर्च दर्ज करें।","زمرہ وار تفصیل دیکھنے کے لیے خرچ درج کریں۔"],
  "Record a transaction to see your cash flow.":["Saisissez une transaction pour afficher vos flux.","Registra una transacción para ver tu flujo de caja.","Voeg een transactie toe om je geldstroom te zien.","Buche eine Transaktion, um den Geldfluss zu sehen.","Registra un movimento per vedere il flusso di cassa.","Registe uma transação para ver o fluxo de caixa.","سجّل معاملة لرؤية التدفق النقدي.","记录一笔交易即可查看现金流。","नकदी प्रवाह देखने के लिए लेन-देन दर्ज करें।","نقدی کی آمد و رفت دیکھنے کے لیے لین دین درج کریں۔"],
  "Other categories":["Autres catégories","Otras categorías","Andere categorieën","Weitere Kategorien","Altre categorie","Outras categorias","فئات أخرى","其他类别","अन्य श्रेणियाँ","دیگر زمرے"],
  "Spent":["Dépensé","Gastado","Uitgegeven","Ausgegeben","Speso","Gasto","المنفق","已支出","खर्च हुआ","خرچ شدہ"],
  "No transactions recorded for this month.":["Aucune transaction enregistrée ce mois-ci.","No hay transacciones este mes.","Geen transacties deze maand.","Keine Transaktionen in diesem Monat.","Nessun movimento questo mese.","Sem transações neste mês.","لا توجد معاملات مسجلة لهذا الشهر.","本月暂无交易。","इस माह कोई लेन-देन दर्ज नहीं है।","اس مہینے کوئی لین دین درج نہیں ہے۔"],
  "Category limits and actual spending":["Limites par catégorie et dépenses réelles","Límites por categoría y gasto real","Categorielimieten en werkelijke uitgaven","Kategorielimits und tatsächliche Ausgaben","Limiti per categoria e spese effettive","Limites por categoria e despesas reais","حدود الفئات والإنفاق الفعلي","分类限额和实际支出","श्रेणी सीमाएँ और वास्तविक खर्च","زمروں کی حدیں اور اصل اخراجات"],
  "Planned":["Prévu","Planificado","Gepland","Geplant","Previsto","Planeado","المخطط","计划金额","नियोजित","منصوبہ شدہ"],
  "Budget categories":["Catégories du budget","Categorías del presupuesto","Budgetcategorieën","Budgetkategorien","Categorie di budget","Categorias do orçamento","فئات الميزانية","预算类别","बजट श्रेणियाँ","بجٹ کے زمرے"],
  "Category":["Catégorie","Categoría","Categorie","Kategorie","Categoria","Categoria","الفئة","类别","श्रेणी","زمرہ"],
  "Remaining":["Restant","Restante","Resterend","Verbleibend","Residuo","Restante","المتبقي","剩余","शेष","باقی"],
  "Actions":["Actions","Acciones","Acties","Aktionen","Azioni","Ações","الإجراءات","操作","कार्रवाइयाँ","کارروائیاں"],
  "Set limit":["Fixer une limite","Fijar límite","Limiet instellen","Limit festlegen","Imposta limite","Definir limite","تحديد حد","设定限额","सीमा तय करें","حد مقرر کریں"],
  "Uncategorized":["Sans catégorie","Sin categoría","Zonder categorie","Ohne Kategorie","Senza categoria","Sem categoria","بلا فئة","未分类","बिना श्रेणी","بلا زمرہ"],
  "Housing":["Logement","Vivienda","Wonen","Wohnen","Abitazione","Habitação","السكن","住房","आवास","رہائش"],
  "Groceries":["Courses","Supermercado","Boodschappen","Lebensmittel","Alimentari","Mercearia","البقالة","杂货","किराना","گروسری"],
  "Utilities":["Services publics","Suministros","Nutsvoorzieningen","Nebenkosten","Utenze","Serviços essenciais","المرافق","水电等公用事业","उपयोगिता बिल","بنیادی سہولیات"],
  "Transport":["Transport","Transporte","Vervoer","Verkehr","Trasporti","Transportes","النقل","交通","यातायात","آمد و رفت"],
  "Personal":["Dépenses personnelles","Personal","Persoonlijk","Persönliches","Spese personali","Pessoal","شخصي","个人","निजी","ذاتی"],
  "Record income and expenses":["Saisissez vos revenus et dépenses","Registra ingresos y gastos","Leg inkomsten en uitgaven vast","Einnahmen und Ausgaben erfassen","Registra entrate e uscite","Registe receitas e despesas","سجّل الدخل والمصروفات","记录收入和支出","आय और खर्च दर्ज करें","آمدنی اور اخراجات درج کریں"],
  "Transaction history":["Historique des transactions","Historial de transacciones","Transactiegeschiedenis","Transaktionsverlauf","Cronologia movimenti","Histórico de transações","سجل المعاملات","交易记录","लेन-देन का इतिहास","لین دین کی تاریخ"],
  "No transactions match these filters.":["Aucune transaction ne correspond aux filtres.","Ninguna transacción coincide con los filtros.","Geen transacties voldoen aan de filters.","Keine Transaktionen entsprechen den Filtern.","Nessun movimento corrisponde ai filtri.","Nenhuma transação corresponde aos filtros.","لا توجد معاملات تطابق عوامل التصفية.","没有符合筛选条件的交易。","इन फ़िल्टरों से कोई लेन-देन मेल नहीं खाता।","کوئی لین دین ان فلٹرز سے مطابقت نہیں رکھتا۔"],
  "{shown} of {all} transactions · Filtered net {net}":["{shown} transactions sur {all} · Solde filtré {net}","{shown} de {all} transacciones · Saldo filtrado {net}","{shown} van {all} transacties · Gefilterd saldo {net}","{shown} von {all} Transaktionen · Gefilterter Saldo {net}","{shown} movimenti su {all} · Saldo filtrato {net}","{shown} de {all} transações · Saldo filtrado {net}","{shown} من {all} معاملة · الصافي بعد التصفية {net}","显示 {shown} / {all} 笔交易 · 筛选后结余 {net}","{all} में से {shown} लेन-देन · फ़िल्टर किया गया शेष {net}","{all} میں سے {shown} لین دین · فلٹر شدہ خالص رقم {net}"],
  "Search":["Rechercher","Buscar","Zoeken","Suchen","Cerca","Pesquisar","بحث","搜索","खोजें","تلاش"],
  "Description, date, or amount":["Description, date ou montant","Descripción, fecha o importe","Omschrijving, datum of bedrag","Beschreibung, Datum oder Betrag","Descrizione, data o importo","Descrição, data ou montante","الوصف أو التاريخ أو المبلغ","描述、日期或金额","विवरण, तारीख़ या राशि","تفصیل، تاریخ یا رقم"],
  "Type":["Type","Tipo","Type","Typ","Tipo","Tipo","النوع","类型","प्रकार","قسم"],
  "All types":["Tous les types","Todos los tipos","Alle typen","Alle Typen","Tutti i tipi","Todos os tipos","جميع الأنواع","所有类型","सभी प्रकार","تمام اقسام"],
  "All categories":["Toutes les catégories","Todas las categorías","Alle categorieën","Alle Kategorien","Tutte le categorie","Todas as categorias","جميع الفئات","所有类别","सभी श्रेणियाँ","تمام زمرے"],
  "Clear filters":["Effacer les filtres","Quitar filtros","Filters wissen","Filter zurücksetzen","Azzera filtri","Limpar filtros","مسح عوامل التصفية","清除筛选","फ़िल्टर हटाएँ","فلٹرز ہٹائیں"],
  "Date":["Date","Fecha","Datum","Datum","Data","Data","التاريخ","日期","तारीख़","تاریخ"],
  "Description":["Description","Descripción","Omschrijving","Beschreibung","Descrizione","Descrição","الوصف","描述","विवरण","تفصیل"],
  "Amount":["Montant","Importe","Bedrag","Betrag","Importo","Montante","المبلغ","金额","राशि","رقم"],
  "Transaction":["Transaction","Transacción","Transactie","Transaktion","Movimento","Transação","معاملة","交易","लेन-देन","لین دین"],
  "Track recurring bills and mark each month paid":["Suivez les factures récurrentes et marquez chaque mois comme payé","Controla facturas recurrentes y marca cada mes como pagado","Volg terugkerende rekeningen en markeer betalingen per maand","Laufende Rechnungen und monatliche Zahlungen verfolgen","Segui le bollette ricorrenti e segna ogni mese come pagato","Acompanhe contas recorrentes e marque cada mês como pago","تابع الفواتير المتكررة وسجّل سدادها شهريًا","跟踪定期账单并标记每月付款","नियमित बिल देखें और हर माह भुगतान चिह्नित करें","مستقل بل ٹریک کریں اور ہر ماہ کی ادائیگی درج کریں"],
  "Scheduled":["Prévu","Programado","Gepland","Geplant","Programmato","Agendado","مجدول","已安排","निर्धारित","طے شدہ"],
  "Paid":["Payé","Pagado","Betaald","Bezahlt","Pagato","Pago","مدفوع","已付","भुगतान हुआ","ادا شدہ"],
  "Unpaid":["Impayé","Pendiente","Onbetaald","Offen","Non pagato","Por pagar","غير مدفوع","未付","बकाया","غیر ادا شدہ"],
  "Bill alerts":["Alertes de factures","Avisos de facturas","Rekeningmeldingen","Rechnungshinweise","Avvisi di scadenza","Alertas de contas","تنبيهات الفواتير","账单提醒","बिल अलर्ट","بل کی یاد دہانیاں"],
  "Current and upcoming month":["Mois en cours et mois suivant","Mes actual y próximo","Huidige en volgende maand","Aktueller und nächster Monat","Mese corrente e successivo","Mês atual e seguinte","الشهر الحالي والشهر القادم","本月和下月","इस माह और अगले माह","موجودہ اور اگلا مہینہ"],
  "Recurring bills":["Factures récurrentes","Facturas recurrentes","Terugkerende rekeningen","Laufende Rechnungen","Bollette ricorrenti","Contas recorrentes","الفواتير المتكررة","定期账单","नियमित बिल","مستقل بل"],
  "Bill":["Facture","Factura","Rekening","Rechnung","Bolletta","Conta","فاتورة","账单","बिल","بل"],
  "Due":["Échéance","Vencimiento","Vervaldatum","Fällig am","Scadenza","Vencimento","تاريخ الاستحقاق","到期日","देय तारीख़","تاریخ ادائیگی"],
  "Status":["Statut","Estado","Status","Status","Stato","Estado","الحالة","状态","स्थिति","حیثیت"],
  "Mark unpaid":["Marquer comme impayé","Marcar pendiente","Markeer onbetaald","Als offen markieren","Segna come non pagato","Marcar por pagar","تحديد كغير مدفوع","标记为未付","बकाया चिह्नित करें","غیر ادا شدہ نشان لگائیں"],
  "Mark paid":["Marquer comme payé","Marcar pagado","Markeer betaald","Als bezahlt markieren","Segna come pagato","Marcar como pago","تحديد كمدفوع","标记为已付","भुगतान चिह्नित करें","ادا شدہ نشان لگائیں"],
  "Due today":["À payer aujourd’hui","Vence hoy","Vandaag te betalen","Heute fällig","Scade oggi","Vence hoje","يستحق اليوم","今天到期","आज देय","آج واجب الادا"],
  "Due in {days}d":["Dans {days} j","Vence en {days} d","Over {days} d","In {days} T. fällig","Scade tra {days} g","Vence em {days} d","يستحق خلال {days} يوم","{days} 天后到期","{days} दिन में देय","{days} دن میں واجب الادا"],
  "{days}d overdue":["Retard de {days} j","{days} d de retraso","{days} d te laat","{days} T. überfällig","{days} g di ritardo","{days} d em atraso","متأخر {days} يوم","已逾期 {days} 天","{days} दिन से बकाया","{days} دن سے بقایا"],
  "+{count} more in Bills Tracker":["+{count} dans le suivi des factures","+{count} en el control de facturas","+{count} bij Rekeningen","+{count} unter Rechnungen","+{count} nelle scadenze","+{count} no controlo de contas","{count} إضافية في متابعة الفواتير","账单管理中还有 {count} 笔","बिल ट्रैकर में {count} और","بل ٹریکر میں مزید {count}"],
  "No overdue bills or bills due in the next {days} days.":["Aucune facture en retard ou à payer dans les {days} prochains jours.","No hay facturas atrasadas ni con vencimiento en los próximos {days} días.","Geen rekeningen te laat of binnen {days} dagen te betalen.","Keine überfälligen oder in den nächsten {days} Tagen fälligen Rechnungen.","Nessuna bolletta scaduta o in scadenza nei prossimi {days} giorni.","Sem contas em atraso ou a vencer nos próximos {days} dias.","لا توجد فواتير متأخرة أو مستحقة خلال {days} يوم.","没有逾期或未来 {days} 天内到期的账单。","कोई बिल बकाया नहीं है या अगले {days} दिनों में देय नहीं है।","کوئی بل بقایا نہیں یا اگلے {days} دن میں واجب الادا نہیں۔"],
  "Record payments in Transactions to include them in monthly spending.":["Saisissez les paiements dans Transactions pour les inclure dans les dépenses mensuelles.","Registra los pagos en Transacciones para incluirlos en el gasto mensual.","Voer betalingen in bij Transacties om ze mee te tellen bij maanduitgaven.","Zahlungen unter Transaktionen erfassen, damit sie in die Monatsausgaben einfließen.","Registra i pagamenti nei Movimenti per includerli nelle spese mensili.","Registe os pagamentos em Transações para os incluir nas despesas mensais.","سجّل الدفعات في المعاملات لإدراجها في الإنفاق الشهري.","在交易中记录付款，即可计入月度支出。","भुगतान को मासिक खर्च में जोड़ने के लिए लेन-देन में दर्ज करें।","ماہانہ اخراجات میں شامل کرنے کے لیے ادائیگیاں لین دین میں درج کریں۔"],
  "Track recurring monthly charges and renewal dates":["Suivez les frais mensuels et les renouvellements","Controla los cargos mensuales y sus renovaciones","Volg maandelijkse kosten en verlengingen","Monatliche Gebühren und Verlängerungstermine im Blick behalten","Segui i costi mensili e le date di rinnovo","Acompanhe cobranças mensais e datas de renovação","تابع الرسوم الشهرية ومواعيد التجديد","跟踪每月费用和续订日期","मासिक शुल्क और नवीनीकरण की तारीख़ें देखें","ماہانہ فیس اور تجدید کی تاریخیں دیکھیں"],
  "Monthly total":["Total mensuel","Total mensual","Maandtotaal","Monatssumme","Totale mensile","Total mensal","الإجمالي الشهري","月度合计","मासिक कुल","ماہانہ کل"],
  "Annual equivalent":["Équivalent annuel","Equivalente anual","Jaarequivalent","Jahresbetrag","Equivalente annuo","Equivalente anual","المكافئ السنوي","折合年费用","समतुल्य वार्षिक राशि","سالانہ مساوی رقم"],
  "Recurring subscriptions":["Abonnements récurrents","Suscripciones recurrentes","Doorlopende abonnementen","Laufende Abonnements","Abbonamenti ricorrenti","Subscrições recorrentes","الاشتراكات المتكررة","定期订阅","नियमित सब्सक्रिप्शन","مستقل سبسکرپشنز"],
  "Subscription":["Abonnement","Suscripción","Abonnement","Abonnement","Abbonamento","Subscrição","اشتراك","订阅","सब्सक्रिप्शन","سبسکرپشن"],
  "Monthly fee":["Frais mensuels","Cuota mensual","Maandbedrag","Monatsgebühr","Costo mensile","Mensalidade","الرسوم الشهرية","月费","मासिक शुल्क","ماہانہ فیس"],
  "Renews":["Renouvellement","Renovación","Verlenging","Verlängerung","Rinnovo","Renovação","يتجدد في","续订日期","नवीनीकरण","تجدید"],
  "Record subscription charges in Transactions to include them in monthly spending.":["Saisissez les frais d’abonnement dans Transactions pour les inclure dans les dépenses mensuelles.","Registra las cuotas en Transacciones para incluirlas en el gasto mensual.","Voer abonnementskosten in bij Transacties om ze mee te tellen bij maanduitgaven.","Abogebühren unter Transaktionen erfassen, damit sie in die Monatsausgaben einfließen.","Registra i costi degli abbonamenti nei Movimenti per includerli nelle spese mensili.","Registe as mensalidades em Transações para as incluir nas despesas mensais.","سجّل رسوم الاشتراك في المعاملات لإدراجها في الإنفاق الشهري.","在交易中记录订阅费用，即可计入月度支出。","सब्सक्रिप्शन शुल्क को मासिक खर्च में जोड़ने के लिए लेन-देन में दर्ज करें।","ماہانہ اخراجات میں شامل کرنے کے لیے سبسکرپشن فیس لین دین میں درج کریں۔"],
  "Track balances and apply payments to each debt":["Suivez les soldes et affectez vos paiements à chaque dette","Consulta los saldos y aplica pagos a cada deuda","Volg saldi en boek aflossingen per schuld","Salden verfolgen und Zahlungen einzelnen Schulden zuordnen","Controlla i saldi e registra i pagamenti per ogni debito","Acompanhe saldos e aplique pagamentos a cada dívida","تابع الأرصدة وسجّل دفعات كل دين","跟踪余额并为每笔债务登记还款","शेष राशि देखें और हर ऋण का भुगतान दर्ज करें","باقی رقم دیکھیں اور ہر قرض کی ادائیگی درج کریں"],
  "Paid down":["Remboursé","Amortizado","Afgelost","Getilgt","Rimborsato","Amortizado","المسدّد","已偿还","चुकाया गया","ادا شدہ قرض"],
  "Starting balances":["Soldes initiaux","Saldos iniciales","Beginsaldi","Anfangssalden","Saldi iniziali","Saldos iniciais","الأرصدة الأولية","初始余额合计","शुरुआती शेष राशियाँ","ابتدائی بقایا رقوم"],
  "Debt accounts":["Comptes de dettes","Cuentas de deuda","Schuldrekeningen","Schuldenkonten","Conti debitori","Contas de dívida","حسابات الديون","债务账户","ऋण खाते","قرض کے کھاتے"],
  "Total paid down":["Total remboursé","Total amortizado","Totaal afgelost","Insgesamt getilgt","Totale rimborsato","Total amortizado","إجمالي المسدّد","已偿还总额","कुल चुकाया गया","کل ادا شدہ قرض"],
  "Account":["Compte","Cuenta","Rekening","Konto","Conto","Conta","حساب","账户","खाता","کھاتہ"],
  "Starting balance":["Solde initial","Saldo inicial","Beginsaldo","Anfangssaldo","Saldo iniziale","Saldo inicial","الرصيد الأولي","初始余额","शुरुआती शेष राशि","ابتدائی بقایا رقم"],
  "Progress":["Progression","Progreso","Voortgang","Fortschritt","Avanzamento","Progresso","التقدّم","进度","प्रगति","پیش رفت"],
  "Pay down":["Rembourser","Amortizar","Aflossen","Tilgen","Rimborsa","Amortizar","سداد دفعة","登记还款","भुगतान करें","قرض ادا کریں"],
  "Debt":["Dette","Deuda","Schuld","Schuld","Debito","Dívida","دين","债务","ऋण","قرض"],
  "Debt balances flow into Net Worth. Use Transactions to record any payment you want reflected in monthly cash flow.":["Les dettes sont prises en compte dans le patrimoine net. Saisissez les paiements dans Transactions pour les intégrer aux flux mensuels.","Los saldos de deuda se incluyen en el patrimonio neto. Registra los pagos en Transacciones para incluirlos en el flujo mensual.","Schuldsaldi tellen mee voor het nettovermogen. Registreer betalingen bij Transacties om ze in de maandelijkse geldstroom te zien.","Schuldsalden fließen ins Nettovermögen ein. Erfasse Zahlungen unter Transaktionen, damit sie im monatlichen Geldfluss erscheinen.","I debiti concorrono al patrimonio netto. Registra i pagamenti nei Movimenti per includerli nel flusso mensile.","Os saldos das dívidas entram no património líquido. Registe pagamentos em Transações para os incluir no fluxo mensal.","تدخل أرصدة الديون في صافي الثروة. سجّل الدفعات في المعاملات لإدراجها في التدفق النقدي الشهري.","债务余额计入净资产。在交易中记录还款，可将其计入月度现金流。","ऋण शेष निवल संपत्ति में गिने जाते हैं। भुगतान को मासिक नकदी प्रवाह में शामिल करने के लिए लेन-देन में दर्ज करें।","قرض کے بقایا جات خالص مالیت میں شامل ہیں۔ ادائیگی ماہانہ نقد بہاؤ میں شامل کرنے کے لیے لین دین میں درج کریں۔"],
  "Set savings targets and track contributions":["Fixez des objectifs d’épargne et suivez les versements","Define metas de ahorro y controla aportaciones","Stel spaardoelen in en volg stortingen","Sparziele festlegen und Einzahlungen verfolgen","Fissa obiettivi di risparmio e segui i versamenti","Defina metas de poupança e acompanhe contribuições","حدّد أهداف الادخار وتابع المساهمات","设定储蓄目标并跟踪存入金额","बचत लक्ष्य तय करें और जमा राशि देखें","بچت کے اہداف مقرر کریں اور جمع رقم دیکھیں"],
  "Saved":["Épargné","Ahorrado","Gespaard","Gespart","Risparmiato","Poupado","المدّخر","已储蓄","बचत हुई","بچت شدہ"],
  "Still needed":["Reste à épargner","Falta por ahorrar","Nog nodig","Noch nötig","Ancora da risparmiare","Ainda por poupar","المبلغ المطلوب","尚需储蓄","अभी आवश्यक","مزید درکار"],
  "Overall progress":["Progression globale","Progreso total","Totale voortgang","Gesamtfortschritt","Avanzamento totale","Progresso total","التقدّم الإجمالي","总体进度","कुल प्रगति","مجموعی پیش رفت"],
  "Your goals":["Vos objectifs","Tus metas","Je doelen","Deine Ziele","I tuoi obiettivi","As suas metas","أهدافك","你的目标","आपके लक्ष्य","آپ کے اہداف"],
  "Total saved":["Total épargné","Total ahorrado","Totaal gespaard","Insgesamt gespart","Totale risparmiato","Total poupado","إجمالي المدّخرات","储蓄总额","कुल बचत","کل بچت"],
  "Goal":["Objectif","Meta","Doel","Ziel","Obiettivo","Meta","هدف","目标","लक्ष्य","ہدف"],
  "Target":["Montant cible","Objetivo","Streefbedrag","Zielbetrag","Importo obiettivo","Valor-alvo","المبلغ المستهدف","目标金额","लक्षित राशि","مطلوبہ رقم"],
  "Add savings":["Ajouter une épargne","Añadir un aporte","Spaargeld toevoegen","Sparbetrag hinzufügen","Aggiungi risparmio","Adicionar poupança","إضافة مدّخرات","添加储蓄","बचत जोड़ें","بچت شامل کریں"],
  "Update your account balances in Net Worth when you want them to reflect new savings.":["Mettez à jour les soldes dans Patrimoine net pour y intégrer la nouvelle épargne.","Actualiza las cuentas en Patrimonio neto para reflejar los nuevos ahorros.","Werk de saldi bij Nettovermogen bij om nieuwe besparingen te verwerken.","Kontosalden unter Nettovermögen aktualisieren, um neue Ersparnisse abzubilden.","Aggiorna i saldi in Patrimonio netto per riflettere i nuovi risparmi.","Atualize os saldos no Património líquido para incluir a nova poupança.","حدّث أرصدة الحسابات في صافي الثروة لإظهار المدّخرات الجديدة.","在净资产中更新账户余额，即可反映新增储蓄。","नई बचत दिखाने के लिए निवल संपत्ति में खाते की शेष राशि अपडेट करें।","نئی بچت دکھانے کے لیے خالص مالیت میں کھاتوں کی رقم اپ ڈیٹ کریں۔"],
  "Save $1 in week 1, $2 in week 2, and increase by $1 each week":["Épargnez 1 $ la première semaine, 2 $ la deuxième, puis 1 $ de plus chaque semaine","Ahorra 1 $ la primera semana, 2 $ la segunda y aumenta 1 $ cada semana","Spaar $ 1 in week 1, $ 2 in week 2 en elke week $ 1 meer","Spare 1 $ in Woche 1, 2 $ in Woche 2 und jede Woche 1 $ mehr","Risparmia 1 $ nella prima settimana, 2 $ nella seconda e aumenta di 1 $ a settimana","Poupe 1 $ na primeira semana, 2 $ na segunda e aumente 1 $ por semana","ادّخر دولارًا في الأسبوع الأول ودولارين في الثاني، ثم زد المبلغ دولارًا كل أسبوع","第 1 周存 1 美元，第 2 周存 2 美元，之后每周增加 1 美元","पहले सप्ताह $1, दूसरे में $2 बचाएँ और हर सप्ताह $1 बढ़ाएँ","پہلے ہفتے $1، دوسرے میں $2 بچائیں اور ہر ہفتے $1 بڑھائیں"],
  "Weeks completed":["Semaines terminées","Semanas completadas","Voltooide weken","Abgeschlossene Wochen","Settimane completate","Semanas concluídas","الأسابيع المكتملة","已完成周数","पूरे हुए सप्ताह","مکمل ہفتے"],
  "Weekly savings":["Épargne hebdomadaire","Ahorro semanal","Wekelijks sparen","Wöchentliche Ersparnisse","Risparmio settimanale","Poupança semanal","الادخار الأسبوعي","每周储蓄","साप्ताहिक बचत","ہفتہ وار بچت"],
  "Week {week}":["Semaine {week}","Semana {week}","Week {week}","Woche {week}","Settimana {week}","Semana {week}","الأسبوع {week}","第 {week} 周","सप्ताह {week}","ہفتہ {week}"],
  "Track asset values and liabilities":["Suivez la valeur des actifs et des dettes","Controla el valor de activos y pasivos","Volg de waarde van bezittingen en schulden","Vermögenswerte und Verbindlichkeiten verfolgen","Monitora il valore di attività e passività","Acompanhe o valor de ativos e passivos","تابع قيم الأصول والالتزامات","跟踪资产和负债金额","संपत्ति और देनदारियों का मूल्य देखें","اثاثوں اور واجبات کی مالیت دیکھیں"],
  "Assets":["Actifs","Activos","Bezittingen","Vermögenswerte","Attività","Ativos","الأصول","资产","संपत्तियाँ","اثاثے"],
  "Liabilities":["Passifs","Pasivos","Schulden","Verbindlichkeiten","Passività","Passivos","الالتزامات","负债","देनदारियाँ","واجبات"],
  "Includes Debt Payoff balances":["Inclut les soldes des dettes suivies","Incluye los saldos de Pago de deudas","Inclusief saldi bij Schulden aflossen","Einschließlich Salden aus der Schuldentilgung","Include i saldi dei debiti da rimborsare","Inclui os saldos de Pagamento de dívidas","تشمل أرصدة سداد الديون","包含债务偿还余额","ऋण चुकौती के शेष शामिल हैं","قرض کی ادائیگی کے بقایا جات شامل ہیں"],
  "Assets and other liabilities":["Actifs et autres passifs","Activos y otros pasivos","Bezittingen en overige schulden","Vermögenswerte und sonstige Verbindlichkeiten","Attività e altre passività","Ativos e outros passivos","الأصول والالتزامات الأخرى","资产和其他负债","संपत्तियाँ और अन्य देनदारियाँ","اثاثے اور دیگر واجبات"],
  "Value":["Valeur","Valor","Waarde","Wert","Valore","Valor","القيمة","价值","मूल्य","مالیت"],
  "Asset":["Actif","Activo","Bezitting","Vermögenswert","Attività","Ativo","أصل","资产","संपत्ति","اثاثہ"],
  "Liability":["Passif","Pasivo","Schuld","Verbindlichkeit","Passività","Passivo","التزام","负债","देनदारी","واجب الادا رقم"],
  "Add liabilities here if you track them outside Debt Payoff.":["Ajoutez ici les passifs suivis hors de la section Remboursement des dettes.","Añade aquí los pasivos que gestiones fuera de Pago de deudas.","Voeg hier schulden toe die je buiten Schulden aflossen bijhoudt.","Erfasse hier Verbindlichkeiten außerhalb der Schuldentilgung.","Aggiungi qui le passività gestite al di fuori di Rimborso debiti.","Adicione aqui os passivos que gere fora de Pagamento de dívidas.","أضف هنا الالتزامات التي تتابعها خارج قسم سداد الديون.","在此添加未在债务偿还中跟踪的负债。","ऋण चुकौती के बाहर रखी देनदारियाँ यहाँ जोड़ें।","قرض کی ادائیگی والے سیکشن سے باہر کے واجبات یہاں شامل کریں۔"],
  "Plan":["Menu","Plan","Plan","Gericht","Menu","Plano","الخطة","计划","योजना","منصوبہ"],
  "Item":["Article","Artículo","Artikel","Artikel","Articolo","Artigo","الصنف","商品","सामान","آئٹم"],
  "Quantity":["Quantité","Cantidad","Aantal","Menge","Quantità","Quantidade","الكمية","数量","मात्रा","مقدار"],
  "Unit cost":["Prix unitaire","Coste unitario","Prijs per stuk","Stückpreis","Prezzo unitario","Preço unitário","سعر الوحدة","单价","इकाई लागत","فی یونٹ لاگت"],
  "Estimate":["Estimation","Estimación","Schatting","Schätzung","Stima","Estimativa","التقدير","预估金额","अनुमान","تخمینہ"],
  "Choose the display language for the entire planner.":["Choisissez la langue d’affichage de tout le planificateur.","Elige el idioma de toda la aplicación.","Kies de weergavetaal voor de hele planner.","Wähle die Anzeigesprache für den gesamten Planer.","Scegli la lingua di visualizzazione dell’intero pianificatore.","Escolha o idioma de apresentação para todo o planeador.","اختر لغة العرض للمخطط بالكامل.","选择整个规划器的显示语言。","पूरे प्लानर की प्रदर्शन भाषा चुनें।","پورے پلانر کی دکھائی جانے والی زبان منتخب کریں۔"],
  "Set your bill alert window and manage the starter data":["Réglez les alertes de factures et gérez les données d’exemple","Configura los avisos de facturas y gestiona los datos de ejemplo","Stel rekeningmeldingen in en beheer de voorbeeldgegevens","Rechnungshinweise einstellen und Beispieldaten verwalten","Imposta gli avvisi e gestisci i dati di esempio","Configure os alertas e faça a gestão dos dados de exemplo","اضبط مواعيد تنبيهات الفواتير وأدر البيانات التجريبية","设置账单提醒时限并管理示例数据","बिल अलर्ट का समय तय करें और उदाहरण डेटा प्रबंधित करें","بل کی یاد دہانی کا وقت مقرر کریں اور نمونہ ڈیٹا منظم کریں"],
  "Choose how far ahead unpaid bills appear on the dashboard. Alerts are shown inside the planner.":["Choisissez combien de jours à l’avance afficher les factures impayées. Les alertes s’affichent dans le planificateur.","Elige con cuánta antelación mostrar las facturas pendientes. Los avisos aparecen en la aplicación.","Kies hoeveel dagen vooraf onbetaalde rekeningen in het overzicht staan. Meldingen verschijnen in de planner.","Lege fest, wie früh unbezahlte Rechnungen in der Übersicht erscheinen. Hinweise werden im Planer angezeigt.","Scegli con quanto anticipo mostrare le bollette non pagate. Gli avvisi compaiono nel pianificatore.","Escolha com quanta antecedência mostrar as contas por pagar. Os alertas aparecem no planeador.","حدّد متى تظهر الفواتير غير المدفوعة في لوحة المعلومات. تظهر التنبيهات داخل المخطط.","选择提前多少天在总览显示未付账单。提醒仅显示在规划器内。","तय करें कि बकाया बिल डैशबोर्ड पर कितने दिन पहले दिखें। अलर्ट प्लानर में दिखते हैं।","طے کریں کہ بقیہ بل ڈیش بورڈ پر کتنے دن پہلے دکھیں۔ یاد دہانیاں پلانر میں دکھتی ہیں۔"],
  "Days before due":["Jours avant échéance","Días antes del vencimiento","Dagen vóór de vervaldatum","Tage vor Fälligkeit","Giorni prima della scadenza","Dias antes do vencimento","الأيام قبل الاستحقاق","提前天数","देय तारीख़ से पहले के दिन","آخری تاریخ سے پہلے دن"],
  "Save preferences":["Enregistrer les préférences","Guardar preferencias","Voorkeuren opslaan","Einstellungen speichern","Salva preferenze","Guardar preferências","حفظ التفضيلات","保存偏好","प्राथमिकताएँ सहेजें","ترجیحات محفوظ کریں"],
  "Demo data":["Données d’exemple","Datos de ejemplo","Voorbeeldgegevens","Beispieldaten","Dati di esempio","Dados de exemplo","بيانات تجريبية","示例数据","डेमो डेटा","نمونہ ڈیٹا"],
  "Restore the original example balances, transactions, budgets, and trackers for the current month.":["Restaurez les soldes, transactions, budgets et suivis d’exemple du mois en cours.","Restaura los saldos, transacciones, presupuestos y registros de ejemplo del mes actual.","Herstel de oorspronkelijke voorbeeldsaldi, transacties, budgetten en overzichten voor deze maand.","Ursprüngliche Beispielsalden, Transaktionen, Budgets und Übersichten für den aktuellen Monat wiederherstellen.","Ripristina saldi, movimenti, budget e registri di esempio per il mese corrente.","Restaure os saldos, transações, orçamentos e registos de exemplo do mês atual.","استعد الأرصدة والمعاملات والميزانيات والسجلات التجريبية للشهر الحالي.","恢复本月的示例余额、交易、预算和跟踪记录。","मौजूदा माह के लिए मूल उदाहरण शेष, लेन-देन, बजट और ट्रैकर बहाल करें।","موجودہ ماہ کے لیے اصل نمونہ رقوم، لین دین، بجٹ اور ٹریکرز بحال کریں۔"],
  "Reset demo data":["Réinitialiser les données d’exemple","Reiniciar datos de ejemplo","Voorbeeldgegevens herstellen","Beispieldaten zurücksetzen","Ripristina dati di esempio","Repor dados de exemplo","إعادة ضبط البيانات التجريبية","重置示例数据","डेमो डेटा रीसेट करें","نمونہ ڈیٹا ری سیٹ کریں"],
  "Restore demo data?":["Restaurer les données d’exemple ?","¿Restaurar los datos de ejemplo?","Voorbeeldgegevens herstellen?","Beispieldaten wiederherstellen?","Ripristinare i dati di esempio?","Restaurar os dados de exemplo?","هل تريد استعادة البيانات التجريبية؟","恢复示例数据？","डेमो डेटा बहाल करें?","نمونہ ڈیٹا بحال کریں؟"],
  "Restore demo data":["Restaurer les données d’exemple","Restaurar datos de ejemplo","Voorbeeldgegevens herstellen","Beispieldaten wiederherstellen","Ripristina dati di esempio","Restaurar dados de exemplo","استعادة البيانات التجريبية","恢复示例数据","डेमो डेटा बहाल करें","نمونہ ڈیٹا بحال کریں"],
  "This replaces all saved entries, progress, and bill preferences with the starter data.":["Les données d’exemple remplaceront les entrées, la progression et les préférences de factures.","Los datos de ejemplo sustituirán los registros, el progreso y las preferencias de facturas.","De voorbeeldgegevens vervangen alle opgeslagen vermeldingen, voortgang en rekeningvoorkeuren.","Beispieldaten ersetzen gespeicherte Einträge, Fortschritte und Rechnungseinstellungen.","I dati di esempio sostituiranno voci, progressi e preferenze sulle bollette.","Os dados de exemplo substituem registos, progresso e preferências de contas.","ستحل البيانات التجريبية محل السجلات والتقدّم وتفضيلات الفواتير المحفوظة.","示例数据将替换已保存的记录、进度和账单偏好。","डेमो डेटा सहेजी गई प्रविष्टियों, प्रगति और बिल प्राथमिकताओं की जगह लेगा।","نمونہ ڈیٹا محفوظ اندراجات، پیش رفت اور بل کی ترجیحات کی جگہ لے گا۔"],
  "Preferences saved":["Préférences enregistrées","Preferencias guardadas","Voorkeuren opgeslagen","Einstellungen gespeichert","Preferenze salvate","Preferências guardadas","تم حفظ التفضيلات","偏好已保存","प्राथमिकताएँ सहेजी गईं","ترجیحات محفوظ ہو گئیں"],
  "Demo data restored":["Données d’exemple restaurées","Datos de ejemplo restaurados","Voorbeeldgegevens hersteld","Beispieldaten wiederhergestellt","Dati di esempio ripristinati","Dados de exemplo restaurados","تمت استعادة البيانات التجريبية","已恢复示例数据","डेमो डेटा बहाल हुआ","نمونہ ڈیٹا بحال ہو گیا"],
  "Cancel":["Annuler","Cancelar","Annuleren","Abbrechen","Annulla","Cancelar","إلغاء","取消","रद्द करें","منسوخ کریں"],
  "Save":["Enregistrer","Guardar","Opslaan","Speichern","Salva","Guardar","حفظ","保存","सहेजें","محفوظ کریں"],
  "Edit":["Modifier","Editar","Bewerken","Bearbeiten","Modifica","Editar","تعديل","编辑","संपादित करें","ترمیم کریں"],
  "Delete":["Supprimer","Eliminar","Verwijderen","Löschen","Elimina","Eliminar","حذف","删除","हटाएँ","حذف کریں"],
  "Add: {item}":["Ajouter : {item}","Añadir: {item}","Toevoegen: {item}","Hinzufügen: {item}","Aggiungi: {item}","Adicionar: {item}","إضافة: {item}","添加{item}","जोड़ें: {item}","شامل کریں: {item}"],
  "Edit: {item}":["Modifier : {item}","Editar: {item}","Bewerken: {item}","Bearbeiten: {item}","Modifica: {item}","Editar: {item}","تعديل: {item}","编辑{item}","संपादित करें: {item}","ترمیم کریں: {item}"],
  "Delete this entry?":["Supprimer cette entrée ?","¿Eliminar este registro?","Deze vermelding verwijderen?","Diesen Eintrag löschen?","Eliminare questa voce?","Eliminar este registo?","حذف هذا السجل؟","删除此记录？","यह प्रविष्टि हटाएँ?","یہ اندراج حذف کریں؟"],
  "Entry deleted":["Entrée supprimée","Registro eliminado","Vermelding verwijderd","Eintrag gelöscht","Voce eliminata","Registo eliminado","تم حذف السجل","记录已删除","प्रविष्टि हटा दी गई","اندراج حذف ہو گیا"],
  "Changes applied":["Modifications appliquées","Cambios aplicados","Wijzigingen toegepast","Änderungen übernommen","Modifiche applicate","Alterações aplicadas","تم تطبيق التغييرات","更改已应用","बदलाव लागू हुए","تبدیلیاں لاگو ہو گئیں"],
  "A category with this name already exists for this month.":["Une catégorie de ce nom existe déjà pour ce mois.","Ya existe una categoría con este nombre para este mes.","Voor deze maand bestaat al een categorie met deze naam.","Für diesen Monat gibt es bereits eine Kategorie mit diesem Namen.","Per questo mese esiste già una categoria con questo nome.","Já existe uma categoria com este nome para este mês.","توجد فئة بهذا الاسم لهذا الشهر بالفعل.","本月已有同名类别。","इस माह इस नाम की श्रेणी पहले से मौजूद है।","اس مہینے اس نام کا زمرہ پہلے سے موجود ہے۔"],
  "Choose or type a category":["Choisissez ou saisissez une catégorie","Elige o escribe una categoría","Kies of typ een categorie","Kategorie wählen oder eingeben","Scegli o digita una categoria","Escolha ou escreva uma categoria","اختر أو اكتب فئة","选择或输入类别","श्रेणी चुनें या लिखें","زمرہ منتخب کریں یا لکھیں"],
  "Name":["Nom","Nombre","Naam","Name","Nome","Nome","الاسم","名称","नाम","نام"],
  "Amount ($)":["Montant ($)","Importe ($)","Bedrag ($)","Betrag ($)","Importo ($)","Montante ($)","المبلغ ($)","金额（美元）","राशि ($)","رقم ($)"],
  "Monthly limit ($)":["Limite mensuelle ($)","Límite mensual ($)","Maandlimiet ($)","Monatslimit ($)","Limite mensile ($)","Limite mensal ($)","الحد الشهري ($)","月度限额（美元）","मासिक सीमा ($)","ماہانہ حد ($)"],
  "Day of the month":["Jour du mois","Día del mes","Dag van de maand","Tag des Monats","Giorno del mese","Dia do mês","يوم الشهر","每月第几日","महीने का दिन","مہینے کا دن"],
  "Bill name":["Nom de la facture","Nombre de la factura","Naam van de rekening","Rechnungsname","Nome della bolletta","Nome da conta","اسم الفاتورة","账单名称","बिल का नाम","بل کا نام"],
  "Subscription name":["Nom de l’abonnement","Nombre de la suscripción","Naam van het abonnement","Abonnementname","Nome dell’abbonamento","Nome da subscrição","اسم الاشتراك","订阅名称","सब्सक्रिप्शन का नाम","سبسکرپشن کا نام"],
  "Monthly fee ($)":["Frais mensuels ($)","Cuota mensual ($)","Maandbedrag ($)","Monatsgebühr ($)","Costo mensile ($)","Mensalidade ($)","الرسوم الشهرية ($)","月费（美元）","मासिक शुल्क ($)","ماہانہ فیس ($)"],
  "Debt name":["Nom de la dette","Nombre de la deuda","Naam van de schuld","Name der Schuld","Nome del debito","Nome da dívida","اسم الدين","债务名称","ऋण का नाम","قرض کا نام"],
  "Remaining balance ($)":["Solde restant ($)","Saldo pendiente ($)","Openstaand saldo ($)","Restbetrag ($)","Saldo residuo ($)","Saldo restante ($)","الرصيد المتبقي ($)","剩余余额（美元）","शेष राशि ($)","بقایا رقم ($)"],
  "Starting balance ($)":["Solde initial ($)","Saldo inicial ($)","Beginsaldo ($)","Anfangssaldo ($)","Saldo iniziale ($)","Saldo inicial ($)","الرصيد الأولي ($)","初始余额（美元）","शुरुआती शेष राशि ($)","ابتدائی بقایا رقم ($)"],
  "Goal name":["Nom de l’objectif","Nombre de la meta","Naam van het doel","Name des Sparziels","Nome dell’obiettivo","Nome da meta","اسم الهدف","目标名称","लक्ष्य का नाम","ہدف کا نام"],
  "Already saved ($)":["Déjà épargné ($)","Ya ahorrado ($)","Al gespaard ($)","Bereits gespart ($)","Già risparmiato ($)","Já poupado ($)","المدّخر حتى الآن ($)","已储蓄（美元）","अब तक की बचत ($)","اب تک کی بچت ($)"],
  "Savings target ($)":["Objectif d’épargne ($)","Meta de ahorro ($)","Spaardoel ($)","Sparziel ($)","Obiettivo di risparmio ($)","Meta de poupança ($)","هدف الادخار ($)","储蓄目标（美元）","बचत लक्ष्य ($)","بچت کا ہدف ($)"],
  "Account name":["Nom du compte","Nombre de la cuenta","Naam van de rekening","Kontoname","Nome del conto","Nome da conta","اسم الحساب","账户名称","खाते का नाम","کھاتے کا نام"],
  "Value ($)":["Valeur ($)","Valor ($)","Waarde ($)","Wert ($)","Valore ($)","Valor ($)","القيمة ($)","价值（美元）","मूल्य ($)","مالیت ($)"],
  "What are you having?":["Qu’allez-vous manger ?","¿Qué vas a comer?","Wat ga je eten?","Was gibt es zu essen?","Cosa mangerai?","O que vai comer?","ماذا ستأكل؟","这餐吃什么？","आप क्या खाएँगे?","آپ کیا کھائیں گے؟"],
  "Payment ($)":["Paiement ($)","Pago ($)","Betaling ($)","Zahlung ($)","Pagamento ($)","Pagamento ($)","الدفعة ($)","还款金额（美元）","भुगतान ($)","ادائیگی ($)"],
  "Analytics":["Analyses","Análisis","Analyses","Analysen","Analisi","Análises","التحليلات","分析","विश्लेषण","تجزیات"],
  "Daily burn rate":["Dépense quotidienne moyenne","Gasto medio diario","Gemiddelde daguitgaven","Tagesausgaben im Schnitt","Spesa media giornaliera","Despesa média diária","متوسط الإنفاق اليومي","日均支出","औसत दैनिक खर्च","اوسط یومیہ خرچ"],
  "Month-over-month":["Évolution mensuelle","Variación mensual","Maand-op-maand","Monatsvergleich","Variazione mensile","Variação mensal","التغير الشهري","环比变化","माह-दर-माह बदलाव","ماہ بہ ماہ تبدیلی"],
  "Unusual expenses":["Dépenses inhabituelles","Gastos inusuales","Ongewone uitgaven","Ungewöhnliche Ausgaben","Spese insolite","Despesas invulgares","مصروفات غير معتادة","异常支出","असामान्य खर्च","غیر معمولی اخراجات"],
  "Next-month forecast":["Prévision du mois prochain","Previsión del próximo mes","Prognose volgende maand","Prognose für den nächsten Monat","Previsione del mese prossimo","Previsão do próximo mês","توقعات الشهر القادم","下月预测","अगले माह का अनुमान","اگلے ماہ کی پیش گوئی"],
  "No prior-month data.":["Aucune donnée pour le mois précédent.","Sin datos del mes anterior.","Geen gegevens over vorige maand.","Keine Daten für den Vormonat.","Nessun dato del mese precedente.","Sem dados do mês anterior.","لا توجد بيانات للشهر السابق.","暂无上月数据。","पिछले माह का डेटा नहीं है।","پچھلے ماہ کا ڈیٹا نہیں ہے۔"],
  "No unusual expenses flagged.":["Aucune dépense inhabituelle détectée.","No se detectaron gastos inusuales.","Geen ongewone uitgaven gevonden.","Keine ungewöhnlichen Ausgaben erkannt.","Nessuna spesa insolita rilevata.","Nenhuma despesa invulgar detetada.","لم يُرصد إنفاق غير معتاد.","未标记异常支出。","कोई असामान्य खर्च नहीं मिला।","کوئی غیر معمولی خرچ نہیں ملا۔"],
  "Offline estimate — refresh when online before relying on this rate.":["Estimation hors ligne — actualisez en ligne avant de vous fier à ce taux.","Estimación sin conexión: actualiza en línea antes de confiar en este tipo.","Offline schatting — vernieuw online voordat u op deze koers vertrouwt.","Offline-Schätzung — online aktualisieren, bevor Sie sich auf diesen Kurs verlassen.","Stima offline: aggiorna online prima di fare affidamento su questo tasso.","Estimativa offline — atualize online antes de confiar nesta taxa.","تقدير دون اتصال — حدّث عبر الإنترنت قبل الاعتماد على هذا السعر.","离线估算——请联网刷新后再依赖此汇率。","ऑफ़लाइन अनुमान — इस दर पर भरोसा करने से पहले ऑनलाइन ताज़ा करें।","آف لائن تخمینہ — اس شرح پر بھروسا کرنے سے پہلے آن لائن تازہ کریں۔"],
  "Cached rate age: {days} day(s)":["Âge du taux en cache : {days} jour(s)","Antigüedad del tipo guardado: {days} día(s)","Leeftijd van opgeslagen koers: {days} dag(en)","Alter des gespeicherten Kurses: {days} Tag(e)","Età del tasso salvato: {days} giorno/i","Idade da taxa guardada: {days} dia(s)","عمر السعر المحفوظ: {days} يوم","缓存汇率已保存 {days} 天","सहेजी गई दर की आयु: {days} दिन","محفوظ شرح کی عمر: {days} دن"],
  "Cached rate is stale (over 30 days) and is not used for conversion.":["Le taux en cache est périmé (plus de 30 jours) et n'est pas utilisé pour la conversion.","El tipo guardado está caducado (más de 30 días) y no se usa para convertir.","Opgeslagen koers is verouderd (meer dan 30 dagen) en wordt niet gebruikt voor conversie.","Gespeicherter Kurs ist veraltet (über 30 Tage) und wird nicht für die Umrechnung verwendet.","Il tasso salvato è scaduto (oltre 30 giorni) e non viene usato per la conversione.","A taxa guardada está desatualizada (mais de 30 dias) e não é usada na conversão.","السعر المحفوظ قديم (أكثر من 30 يومًا) ولا يُستخدم في التحويل.","缓存汇率已过期（超过 30 天），不会用于换算。","सहेजी गई दर पुरानी है (30 दिन से अधिक) और रूपांतरण में उपयोग नहीं होती।","محفوظ شرح پرانی ہے (30 دن سے زیادہ) اور تبدیلی میں استعمال نہیں ہوتی۔"],
  "Bundled offline estimate (approximate, {asOf})":["Estimation hors ligne intégrée (approximative, {asOf})","Estimación sin conexión incluida (aproximada, {asOf})","Ingebouwde offline schatting (bij benadering, {asOf})","Eingebaute Offline-Schätzung (ungefähr, {asOf})","Stima offline integrata (approssimativa, {asOf})","Estimativa offline incluída (aproximada, {asOf})","تقدير مدمج دون اتصال (تقريبي، {asOf})","内置离线估算（近似值，{asOf}）","अंतर्निहित ऑफ़लाइन अनुमान (लगभग, {asOf})","شامل آف لائن تخمینہ (تقریباً، {asOf})"],
  "This shortfall is this month's cash-flow gap, not your total debt balance.":["Ce manque est l'écart de trésorerie de ce mois, pas le solde total de vos dettes.","Este déficit es la brecha de flujo de este mes, no tu deuda total.","Dit tekort is het kasstroomgat van deze maand, niet uw totale schuld.","Dieser Fehlbetrag ist die Cashflow-Lücke dieses Monats, nicht Ihre Gesamtschuld.","Questo disavanzo è il divario di cassa del mese, non il debito totale.","Este défice é a diferença de fluxo deste mês, não a sua dívida total.","هذا العجز هو فجوة التدفق النقدي لهذا الشهر، وليس إجمالي ديونك.","此缺口是本月现金流差额，不是您的债务总额。","यह कमी इस माह का नकदी प्रवाह अंतर है, आपका कुल ऋण नहीं।","یہ کمی اس مہینے کے نقد بہاؤ کا فرق ہے، آپ کا کل قرض نہیں۔"],
  "Cash net before targets":["Solde net avant objectifs","Neto antes de objetivos","Netto vóór doelen","Netto vor Zielen","Netto prima degli obiettivi","Líquido antes das metas","الصافي قبل الأهداف","目标前净额","लक्ष्यों से पहले शुद्ध राशि","اہداف سے پہلے خالص رقم"],
  "Net after targets = cash net − save this month − pay this month.":["Net après objectifs = solde net − épargne du mois − paiements du mois.","Neto tras objetivos = neto − ahorro del mes − pagos del mes.","Netto na doelen = netto − sparen deze maand − betalen deze maand.","Netto nach Zielen = Netto − Sparen diesen Monat − Zahlungen diesen Monat.","Netto dopo gli obiettivi = netto − risparmio del mese − pagamenti del mese.","Líquido após metas = líquido − poupança do mês − pagamentos do mês.","الصافي بعد الأهداف = الصافي − ادخار الشهر − مدفوعات الشهر.","目标后净额 = 净额 − 本月储蓄 − 本月还款。","लक्ष्यों के बाद शुद्ध = शुद्ध − इस माह की बचत − इस माह का भुगतान।","اہداف کے بعد خالص = خالص − اس مہینے کی بچت − اس مہینے کی ادائیگی۔"],
  "Opened as a file: data is saved in this browser for this file location. Moving or renaming the file, or switching browser, starts fresh — export JSON/CSV as backup.":["Ouvert comme fichier : les données sont enregistrées dans ce navigateur pour cet emplacement. Déplacer ou renommer le fichier, ou changer de navigateur, repart de zéro — exportez JSON/CSV en sauvegarde.","Abierto como archivo: los datos se guardan en este navegador para esta ubicación. Mover o renombrar el archivo, o cambiar de navegador, empieza de cero: exporta JSON/CSV como copia.","Geopend als bestand: gegevens worden in deze browser voor deze bestandslocatie opgeslagen. Verplaatsen/hernoemen of van browser wisselen begint opnieuw — exporteer JSON/CSV als back-up.","Als Datei geöffnet: Daten werden in diesem Browser für diesen Dateipfad gespeichert. Verschieben/Umbenennen oder Browserwechsel beginnt neu — JSON/CSV als Sicherung exportieren.","Aperto come file: i dati sono salvati in questo browser per questa posizione. Spostare/rinominare il file o cambiare browser ricomincia da capo: esporta JSON/CSV come backup.","Aberto como ficheiro: os dados ficam neste navegador para esta localização. Mover/renomear ou mudar de navegador recomeça — exporte JSON/CSV como cópia.","فُتح كملف: تُحفظ البيانات في هذا المتصفح لهذا الموقع. نقل الملف أو إعادة تسميته أو تغيير المتصفح يبدأ من جديد — صدّر JSON/CSV كنسخة احتياطية.","以文件方式打开：数据保存在此浏览器中并与此文件位置绑定。移动/重命名文件或更换浏览器将重新开始——请导出 JSON/CSV 备份。","फ़ाइल के रूप में खुला: डेटा इस ब्राउज़र में इस फ़ाइल स्थान के लिए सहेजा जाता है। फ़ाइल हटाने/नाम बदलने या ब्राउज़र बदलने से नया शुरू होगा — JSON/CSV निर्यात करें।","فائل کے طور پر کھلا: ڈیٹا اس براؤزر میں اس فائل کی جگہ کے لیے محفوظ ہے۔ فائل منتقل/نام بدلنے یا براؤزر بدلنے سے نیا آغاز ہوگا — JSON/CSV برآمد کریں۔"],
  "Contribution ($)":["Versement ($)","Aporte ($)","Storting ($)","Einzahlung ($)","Versamento ($)","Contribuição ($)","المساهمة ($)","存入金额（美元）","योगदान ($)","جمع رقم ($)"]
};
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(languages, value);
export const isRTL = (language: Language) => language === 'ar' || language === 'ur';
export function translate(language: Language, message: string, values: Record<string, string | number> = {}) {
  const translated = updatedLabels[message]?.[language] ?? (Object.hasOwn(translations, message)
    ? translations[message][translationOrder.indexOf(language)] : undefined);
  return (translated ?? message).replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token);
}
