export type MeasureUnit = 'kg' | 'Ltrs' | 'pcs';

export interface DishUnitMeta {
  unit: MeasureUnit;
  comboNote?: string;
}

const RAW_ITEM_UNITS: Record<string, string> = {
  'aam panna': 'Ltrs',
  'aloo baingan chokha': 'Kg',
  'aloo beans': 'Kg',
  'aloo bhujia': 'Kg',
  'aloo bonda': 'Countable',
  'aloo chana curry': 'Kg',
  'aloo curry': 'Kg',
  'aloo gadda vepudu': 'Kg',
  'aloo gobhi adraki': 'Kg',
  'aloo gobi matar': 'Kg',
  'aloo hara pyaz': 'Kg',
  'aloo kofta curry': 'Kg',
  'aloo matar dry': 'Kg',
  'aloo matar gravy': 'Kg',
  'aloo methi': 'Kg',
  'aloo parwal / shimla mirch': 'Kg',
  'aloo prantha': 'Countable',
  'aloo pyaz masaledar': 'Kg',
  'aloo sabji': 'Kg',
  'aloo shimla': 'Kg',
  'aloo shimla mirch': 'Kg',
  'andhra veg biryani': 'Kg',
  'arbi ajwaini masala': 'Kg',
  'arbi pulusu': 'Ltrs',
  'arhar dal': 'Ltrs',
  'artikai vepudu': 'Kg',
  'avial': 'Kg',
  'bagara baingan': 'Kg',
  'balushahi': 'Countable',
  'banana': 'Countable',
  'fresh banana': 'Countable',
  'beans dum fry': 'Kg',
  'beans poriyal': 'Kg',
  'beans tomato aloo curry': 'Kg',
  'beerakaya pappu': 'Ltrs',
  'beingan bhartha / gobi gajar matar': 'Kg',
  'besan burfi': 'Countable',
  'bhaji': 'Kg',
  'bhel poori': 'Kg',
  'bhindi do pyaza': 'Kg',
  'bhindi masala': 'Kg',
  'bhindi pulusu': 'Ltrs',
  'bhuna onion pulao': 'Kg',
  'bisi bele bath': 'Kg',
  'black chana': 'Ltrs',
  'black chana masala': 'Kg',
  'bombay sandwich': 'Countable',
  'boondi laddu': 'Countable',
  'boondi raita': 'Ltrs',
  'bread pakoda': 'Countable',
  'bread pakora': 'Countable',
  'bread roll': 'Countable',
  'brown bread': 'Countable',
  'brown bread & jam': 'Countable',
  'butter (one sachet)': 'Countable',
  'one sachet': 'Countable',
  'cabbage dum fry with chana dal': 'Kg',
  'cabbage pappu': 'Ltrs',
  'cabbage poriyal': 'Kg',
  'cauliflower poriyal': 'Kg',
  'chamagadda pulusu': 'Ltrs',
  'chana/matar gravy': 'Kg',
  'chikkudukaya curry': 'Kg',
  'chitranna rice': 'Kg',
  'coconut chutney': 'Kg',
  'coconut laddu': 'Countable',
  'coconut rice': 'Kg',
  'coffee': 'Ltrs',
  'cold sandwich': 'Countable',
  'coriander coconut chutney': 'Kg',
  'cucumber/ghiya raita': 'Ltrs',
  'curd rice': 'Kg',
  'cut fruits': 'Kg',
  'fresh cut fruits': 'Kg',
  'daheli': 'Countable',
  'dabeli': 'Countable',
  'dahi bhalla': 'Countable',
  'dal makhni': 'Ltrs',
  'dal makhani': 'Ltrs',
  'dal milijuli': 'Ltrs',
  'dal palak': 'Ltrs',
  'donda kaya fry': 'Kg',
  'drum stick sambhar': 'Ltrs',
  'drumstick baingan matar': 'Kg',
  'drumstick tomato': 'Kg',
  'dum aloo': 'Kg',
  'fried rice / noodles': 'Kg',
  'fruit custard': 'Ltrs',
  'fruit raita': 'Ltrs',
  'fryums': 'Kg',
  'gajar ka halwa / ice cream': 'Kg / Ltrs',
  'garlic pepper rasam': 'Ltrs',
  'ghia kofta curry': 'Kg',
  'green chutney': 'Kg',
  'green salad': 'Kg',
  'green salad and imly chutney': 'Kg',
  'gulab jamun': 'Countable',
  'gutti vankaya': 'Kg',
  'hakka noodles': 'Kg',
  'hari moong dal': 'Ltrs',
  'hing jeera aloo (dry)': 'Kg',
  'hot pongal': 'Kg',
  'hyderabadi biryani': 'Kg',
  'idli with sambhar': 'Countable + Ltrs',
  'imly chutney': 'Kg',
  'indori poha': 'Kg',
  'jam': 'Kg',
  'jeera onion pulao': 'Kg',
  'jeera rice': 'Kg',
  'kachauri': 'Countable',
  'kadai paneer': 'Kg',
  'kamal aloo fry': 'Kg',
  'kandhi pappu': 'Ltrs',
  'kandru 65': 'Kg',
  'kandru masala': 'Kg',
  'kara kuzhambu': 'Ltrs',
  'kerala urulai roast': 'Kg',
  'khatta mootha petha': 'Kg',
  'khatta meetha petha': 'Kg',
  'kheer': 'Ltrs',
  'khuska': 'Kg',
  'kulcha': 'Countable',
  'kulcha (toasted)': 'Countable',
  'lauki / tori lahsun': 'Kg',
  'lauki mint raita': 'Ltrs',
  'lemon rice': 'Kg',
  'lemon water': 'Ltrs',
  'lobia dal': 'Ltrs',
  'majjiga pulusu': 'Ltrs',
  'manchurian': 'Kg',
  'mangalore bajji': 'Countable',
  'masala tea': 'Ltrs',
  'masala chai': 'Ltrs',
  'masala vegetable idli': 'Countable',
  'mash chana dal': 'Ltrs',
  'mash ki dal': 'Ltrs',
  'matar nutri': 'Kg',
  'matar paneer / mixed mushroom': 'Kg',
  'matar pulao': 'Kg',
  'meal maker curry': 'Kg',
  'medu vada with sambhar': 'Countable + Ltrs',
  'milk dalia': 'Ltrs',
  'minapa punugulu': 'Countable',
  'missi prantha': 'Countable',
  'mix dal sprouts': 'Kg',
  'mix veg': 'Kg',
  'mix veg kofta': 'Kg',
  'mix veg poriyal': 'Kg',
  'mix veg uthappam': 'Countable',
  'mix-veg raita': 'Ltrs',
  'moong chilka dal': 'Ltrs',
  'moong dal halwa / ice cream': 'Kg / Ltrs',
  'moong sprouts': 'Kg',
  'mor kuzhambu': 'Ltrs',
  'mudha pappu': 'Ltrs',
  'mushroom chettinad curry': 'Kg',
  'mushroom matar / methi malai matar': 'Kg',
  'mysore bonda': 'Countable',
  'mysore sambhar': 'Ltrs',
  'nutri chilly': 'Kg',
  'nutri gravy': 'Kg',
  'nutri keema matar': 'Kg',
  'pachi pulusu': 'Ltrs',
  'packed curd': 'Countable',
  'palak corn + makki roti / poori': 'Kg + Countable',
  'palak corn / chana': 'Kg',
  'palak paneer / kadai paneer': 'Kg',
  'panchratani dal': 'Ltrs',
  'paneer butter masala': 'Kg',
  'paneer do pyaza': 'Kg',
  'pappu charu': 'Ltrs',
  'paruppu urundai kulambu': 'Ltrs',
  'pasi paruppu sambhar': 'Ltrs',
  'pav bhaji': 'Countable + Kg',
  'peanut chutney': 'Kg',
  'pepper rasam': 'Ltrs',
  'pickle': 'Kg',
  'pickled onion': 'Kg',
  'pindi chhole': 'Ltrs',
  'plain curd': 'Kg',
  'plain milk': 'Ltrs',
  'plain prantha': 'Countable',
  'plain rice': 'Kg',
  'poori': 'Countable',
  'potato 65': 'Kg',
  'potato peas poriyal': 'Kg',
  'pudina rice': 'Kg',
  'puliyodharai': 'Kg',
  'punjabi kadhi pakoda': 'Ltrs',
  'ragi porridge': 'Ltrs',
  'rajma': 'Ltrs',
  'rajma masala': 'Ltrs',
  'rajma rasila': 'Ltrs',
  'rasgulla': 'Countable',
  'rooh afza': 'Ltrs',
  'roti': 'Countable',
  'roti / lisi': 'Countable',
  'roti and ajwain roti': 'Countable',
  'roti and bhatura': 'Countable',
  'roti and missi roti': 'Countable',
  'roti and spinach roti': 'Countable',
  'sabut masoor dal': 'Ltrs',
  'saji halwa': 'Kg',
  'sooji halwa': 'Kg',
  'sambhar': 'Ltrs',
  'samosa': 'Countable',
  'sarson saag + makki roti / poori': 'Kg + Countable',
  'seasonal vegetable': 'Kg',
  'senaga pappu': 'Ltrs',
  'seviyan kheer': 'Ltrs',
  'south tomato chutney': 'Kg',
  'soya & matar dum biryani': 'Kg',
  'soya biryani': 'Kg',
  'soya chaap masala': 'Kg',
  'soya paneer bhurji': 'Kg',
  'soya paneer prantha': 'Countable',
  'soyaseed sprouts': 'Kg',
  'stuffed aloo/mooli methi prantha': 'Countable',
  'stuffed gobi/onion prantha': 'Countable',
  'stuffed mix prantha': 'Countable',
  'stuffed mooli/onion prantha': 'Countable',
  'sweet dalia': 'Kg',
  'tamarind rasam': 'Ltrs',
  'tang': 'Ltrs',
  'tea': 'Ltrs',
  'thakkali sambhar': 'Ltrs',
  'tomato bath': 'Kg',
  'tomato chutney': 'Kg',
  'tomato gojju': 'Kg',
  'tomato ketchup': 'Kg',
  'tomato meal maker': 'Kg',
  'tomato pappu': 'Ltrs',
  'tomato rasam': 'Ltrs',
  'tomato rice': 'Kg',
  'turnip peas curry': 'Kg',
  'vada curry': 'Kg',
  'vada pav': 'Countable',
  'vaskaya curry': 'Kg',
  'veg 65 / cabbage 65': 'Kg',
  'veg 65 / mirchi bajji': 'Kg / Countable',
  'veg bajji': 'Countable',
  'veg coleslaw sandwich': 'Countable',
  'veg dum biryani': 'Kg',
  'veg pulao': 'Kg',
  'veg. stuffed toast': 'Countable',
  'vegetable kurma': 'Kg',
  'vegetable macaroni': 'Kg',
  'vegetable rawa upma': 'Kg',
  'vegetable sagu': 'Kg',
  'vegetable sambhar': 'Ltrs',
  'vengaya sambhar (onion)': 'Ltrs',
  'vermicelli upma': 'Kg',
  'white bread': 'Countable',
  'white bread & jam': 'Countable',
  'white chana': 'Ltrs',
  'yellow dal fry': 'Ltrs',
  'yellow moong dal': 'Ltrs',
  'zimikand pulusu': 'Ltrs',
};

function rawSpecToUnitMeta(raw: string): DishUnitMeta {
  const lower = raw.toLowerCase();
  const isCombo = raw.includes('+') || raw.includes('/');
  if (lower.startsWith('countable')) {
    return { unit: 'pcs', ...(isCombo ? { comboNote: raw } : {}) };
  }
  if (lower.startsWith('ltrs')) {
    return { unit: 'Ltrs', ...(isCombo ? { comboNote: raw } : {}) };
  }
  return { unit: 'kg', ...(isCombo ? { comboNote: raw } : {}) };
}

function cleanDishKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/\((?:seasonal|dry|toasted|onion|one sachet|saji halwa)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeMeasureUnit(raw?: string | null): MeasureUnit {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'ltrs' || lower === 'ltr' || lower === 'l' || lower === 'liter' || lower === 'liters' || lower === 'litres') {
    return 'Ltrs';
  }
  if (lower === 'pcs' || lower === 'pc' || lower === 'countable' || lower === 'count' || lower === 'pieces' || lower === 'piece') {
    return 'pcs';
  }
  return 'kg';
}

export function detectDishUnit(dishName: string): DishUnitMeta {
  const exact = dishName.toLowerCase().replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  if (exact && RAW_ITEM_UNITS[exact]) {
    return rawSpecToUnitMeta(RAW_ITEM_UNITS[exact]);
  }

  const cleaned = cleanDishKey(dishName);
  if (cleaned && RAW_ITEM_UNITS[cleaned]) {
    return rawSpecToUnitMeta(RAW_ITEM_UNITS[cleaned]);
  }

  // Handle menu strings like "Bombay Sandwich with Tomato Ketchup" or "Samosa with Tomato Ketchup"
  const beforeWith = cleaned.split(/\s+with\s+/)[0]?.trim();
  if (beforeWith && RAW_ITEM_UNITS[beforeWith]) {
    return rawSpecToUnitMeta(RAW_ITEM_UNITS[beforeWith]);
  }

  // Keyword fallbacks for custom dishes
  if (/\b(tea|chai|coffee|milk|lassi|panna|afza|tang|lemon water|sambhar|sambar|rasam|kadhi|pappu|pulusu|kuzhambu|kulambu|raita|kheer|custard|porridge|milk dalia|chhole|chole|rajma|dal|soup|juice)\b/.test(cleaned)) {
    return { unit: 'Ltrs' };
  }
  if (/\b(roti|chapati|prantha|paratha|poori|puri|bhatura|kulcha|bread|toast|sandwich|roll|vada|samosa|pakoda|pakora|kachauri|kachori|dabeli|daheli|bonda|bajji|punugulu|idli|dosa|uthappam|banana|laddu|burfi|barfi|jamun|rasgulla|balushahi|dahi bhalla|sachet|packed curd)\b/.test(cleaned) && !/\bbhel poori\b/.test(cleaned) && !/\bvada curry\b/.test(cleaned)) {
    return { unit: 'pcs' };
  }
  return { unit: 'kg' };
}

/**
 * Approximate weight in kg per 1 piece, used ONLY for aggregating Admin Waste (kg)
 * across mixed-unit dishes. Forecasting always uses native units (kg / Ltrs / pcs).
 */
export function estimateKgPerUnit(dishName: string, unit: MeasureUnit): number {
  if (unit === 'kg' || unit === 'Ltrs') return 1;
  const lower = dishName.toLowerCase();
  if (/\b(sachet|butter)\b/.test(lower)) return 0.01;
  if (/\b(bread)\b/.test(lower) && !/\b(roll|pakoda|pakora)\b/.test(lower)) return 0.03;
  if (/\b(roti|chapati|poori|puri|idli|punugulu)\b/.test(lower)) return 0.04;
  if (/\b(gulab jamun|rasgulla|laddu|burfi|barfi|balushahi|bonda|bajji|dahi bhalla)\b/.test(lower)) return 0.05;
  if (/\b(samosa|kachauri|kachori|dabeli|daheli|vada|roll|pakoda|pakora)\b/.test(lower)) return 0.08;
  if (/\b(prantha|paratha|kulcha|uthappam|bhatura|packed curd)\b/.test(lower)) return 0.1;
  if (/\b(sandwich|toast|banana|vada pav|pav bhaji)\b/.test(lower)) return 0.12;
  return 0.06;
}

export function formatPerStudentServing(perHeadValue: number, unit: MeasureUnit): string {
  if (!perHeadValue || perHeadValue <= 0) return unit === 'pcs' ? '0 pcs' : unit === 'Ltrs' ? '0 ml' : '0 g';
  if (unit === 'pcs') {
    const rounded = Number(perHeadValue.toFixed(1));
    return `${rounded} ${rounded === 1 ? 'pc' : 'pcs'}`;
  }
  if (unit === 'Ltrs') {
    return `${Math.round(perHeadValue * 1000)} ml`;
  }
  return `${Math.round(perHeadValue * 1000)} g`;
}

export function formatQtyWithUnit(qty: number, unit: MeasureUnit): string {
  if (unit === 'pcs') {
    return `${Math.round(qty).toLocaleString('en-IN')} pcs`;
  }
  return `${Number(qty.toFixed(1)).toLocaleString('en-IN')} ${unit}`;
}
