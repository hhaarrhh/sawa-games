import { SHAHAD_GAMES_REGISTRY, ShahadGameEntry } from './gamesRegistry';

export interface TelegramPlayerProfile {
  id: string;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  isTelegramAuthenticated: boolean;
}

export const TELEGRAM_BOT_HANDLE = '@UT10_BOT';

export const MINECRAFT_BOT_KEYWORDS = ['ماين كرافت', 'ماينكرافت', 'minecraft'];

export const MINECRAFT_RULES_SUMMARY_AR =
  'اجمع الموارد، اصنع الأدوات والأسلحة، ابنِ قلعتك، وقاتل الوحوش أو نافس أصدقاءك في عالم ثلاثي الأبعاد مفتوح!';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        disableVerticalSwipes?: () => void;
        initDataUnsafe?: {
          user?: {
            id: number;
            first_name: string;
            last_name?: string;
            username?: string;
            photo_url?: string;
          };
          start_param?: string;
          chat?: {
            id: number;
            title?: string;
          };
        };
        openTelegramLink?: (url: string) => void;
        HapticFeedback?: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
        };
      };
    };
  }
}

export function initTelegramPlayerProfile(): TelegramPlayerProfile {
  try {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      if (typeof tg.disableVerticalSwipes === 'function') {
        tg.disableVerticalSwipes();
      }
      const user = tg.initDataUnsafe?.user;
      if (user && user.id) {
        return {
          id: String(user.id),
          first_name: user.first_name || 'لاعب شهد',
          last_name: user.last_name,
          username: user.username,
          photo_url: user.photo_url,
          isTelegramAuthenticated: true,
        };
      }
    }
  } catch {
    // Graceful browser fallback when opened outside Telegram WebView
  }

  const storedGuestId = localStorage.getItem('shahad_guest_id');
  const guestId = storedGuestId || `guest_${Math.floor(100000 + Math.random() * 900000)}`;
  if (!storedGuestId) {
    localStorage.setItem('shahad_guest_id', guestId);
  }

  return {
    id: guestId,
    first_name: 'بطل شهد',
    username: 'shahad_player',
    isTelegramAuthenticated: false,
  };
}

export interface GroupChallengeMatch {
  matchedGame: ShahadGameEntry;
  roomCode: string;
  challengeMode: 'group_open' | 'friend_duel';
  rawText: string;
}

/**
 * Telegram Group Challenge Handler for @UT10_BOT
 * Matches ["ماين كرافت", "ماينكرافت", "minecraft"] with or without replying to a friend.
 */
export function handleTelegramGroupBotMessage(
  messageText: string,
  hasReplyToFriend = false
): GroupChallengeMatch | null {
  const normalized = messageText.trim().toLowerCase();
  if (!normalized) return null;

  for (const game of SHAHAD_GAMES_REGISTRY) {
    const isMatch = game.botKeywords.some((kw) => normalized.includes(kw.toLowerCase()));
    if (isMatch) {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let roomCode = '';
      for (let i = 0; i < 6; i++) {
        roomCode += chars[Math.floor(Math.random() * chars.length)];
      }
      return {
        matchedGame: game,
        roomCode,
        challengeMode: hasReplyToFriend ? 'friend_duel' : 'group_open',
        rawText: messageText,
      };
    }
  }
  return null;
}

export function buildRoomInviteUrl(roomCode: string): string {
  const cleanCode = roomCode.trim().toUpperCase();
  return `https://t.me/UT10_BOT/app?startapp=mc_${cleanCode}`;
}

export function buildDirectWebRoomUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('game', 'minecraft');
  url.searchParams.set('room', roomCode.trim().toUpperCase());
  return url.toString();
}

export function parseInitialDeepLink(): { gameId?: string; roomCode?: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const gameParam = params.get('game');
    if (roomParam) {
      return { gameId: gameParam || 'minecraft', roomCode: roomParam.toUpperCase() };
    }
    const startParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
    if (startParam && startParam.startsWith('mc_')) {
      return {
        gameId: 'minecraft',
        roomCode: startParam.slice(3).toUpperCase(),
      };
    }
  } catch {
    // Ignore URL errors
  }
  return {};
}
