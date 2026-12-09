export interface ShahadGameEntry {
  id: string;
  titleAr: string;
  titleEn: string;
  category: string;
  minPlayers: number;
  maxPlayers: number;
  supportsSolo: boolean;
  supportsMultiplayerRooms: boolean;
  supportsGroupBotChallenge: boolean;
  badgeAr?: string;
  accentColor: string;
  rulesSummaryAr: string;
  botKeywords: string[];
  featured?: boolean;
}

export const SHAHAD_GAMES_REGISTRY: ShahadGameEntry[] = [
  {
    id: 'minecraft',
    titleAr: 'ماين كرافت',
    titleEn: 'Minecraft 3D',
    category: 'مغامرات وبناء',
    minPlayers: 1,
    maxPlayers: 4,
    supportsSolo: true,
    supportsMultiplayerRooms: true,
    supportsGroupBotChallenge: true,
    badgeAr: 'عالم مفتوح 3D',
    accentColor: '#5D9B3A',
    rulesSummaryAr:
      'اجمع الموارد، اصنع الأدوات والأسلحة، ابنِ قلعتك، وقاتل الوحوش أو نافس أصدقاءك في عالم ثلاثي الأبعاد مفتوح!',
    botKeywords: ['ماين كرافت', 'ماينكرافت', 'minecraft'],
    featured: true,
  },
  {
    id: 'xo-arena',
    titleAr: 'إكس أو السريعة',
    titleEn: 'Tic-Tac-Toe Blitz',
    category: 'ذكاء وتحدي',
    minPlayers: 1,
    maxPlayers: 2,
    supportsSolo: true,
    supportsMultiplayerRooms: true,
    supportsGroupBotChallenge: true,
    badgeAr: 'كلاسيك',
    accentColor: '#2DC4F6',
    rulesSummaryAr: 'كوّن صفاً من 3 رموز متتالية أفقياً أو عمودياً أو قطرياً قبل منافسك!',
    botKeywords: ['اكس او', 'xo'],
  },
  {
    id: 'chess-royal',
    titleAr: 'الشطرنج الملكي',
    titleEn: 'Royal Chess',
    category: 'استراتيجية',
    minPlayers: 1,
    maxPlayers: 2,
    supportsSolo: true,
    supportsMultiplayerRooms: true,
    supportsGroupBotChallenge: true,
    badgeAr: 'استراتيجي',
    accentColor: '#F59E0B',
    rulesSummaryAr: 'خطط لتحركاتك وحاصر ملك الخصم لتحقيق كش ملك في مواجهة ذهنية مثيرة.',
    botKeywords: ['شطرنج', 'chess'],
  },
  {
    id: 'ludo-star',
    titleAr: 'لودو الأصدقاء',
    titleEn: 'Ludo Party',
    category: 'ألعاب لوحية',
    minPlayers: 2,
    maxPlayers: 4,
    supportsSolo: true,
    supportsMultiplayerRooms: true,
    supportsGroupBotChallenge: true,
    badgeAr: 'جماعي',
    accentColor: '#EC4899',
    rulesSummaryAr: 'ارمِ النرد وأوصل جميع أحجارك الأربع إلى منطقة الأمان في الوسط أولاً!',
    botKeywords: ['لودو', 'ludo'],
  },
];

export function getSoloGamesCount(): number {
  return SHAHAD_GAMES_REGISTRY.filter((g) => g.supportsSolo).length;
}

export function getMultiplayerGamesCount(): number {
  return SHAHAD_GAMES_REGISTRY.filter((g) => g.supportsMultiplayerRooms).length;
}

export function getGameById(id: string): ShahadGameEntry | undefined {
  return SHAHAD_GAMES_REGISTRY.find((g) => g.id === id);
}
