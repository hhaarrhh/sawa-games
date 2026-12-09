import React, { useState } from 'react';
import {
  Gamepad2,
  Users,
  Sparkles,
  MessageCircle,
  Send,
  Trophy,
  Info,
  Play,
} from 'lucide-react';
import {
  getMultiplayerGamesCount,
  getSoloGamesCount,
  SHAHAD_GAMES_REGISTRY,
  ShahadGameEntry,
} from '../platform/gamesRegistry';
import {
  handleTelegramGroupBotMessage,
  MINECRAFT_RULES_SUMMARY_AR,
  TELEGRAM_BOT_HANDLE,
  TelegramPlayerProfile,
} from '../platform/telegramIntegration';
import { MinecraftCardCover } from './MinecraftCardCover';
import { LaunchMinecraftConfig, MinecraftModeModal } from './MinecraftModeModal';

interface ShahadPlatformLobbyProps {
  player: TelegramPlayerProfile;
  initialRoomCode?: string;
  onLaunchMinecraft: (config: LaunchMinecraftConfig) => void;
}

export const ShahadPlatformLobby: React.FC<ShahadPlatformLobbyProps> = ({
  player,
  initialRoomCode,
  onLaunchMinecraft,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [showMinecraftModal, setShowMinecraftModal] = useState<boolean>(Boolean(initialRoomCode));
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(initialRoomCode);
  const [botCommandInput, setBotCommandInput] = useState<string>('ماين كرافت');
  const [botResponseMsg, setBotResponseMsg] = useState<string | null>(null);
  const [rulesToastGame, setRulesToastGame] = useState<ShahadGameEntry | null>(null);

  const soloCount = getSoloGamesCount();
  const multiCount = getMultiplayerGamesCount();

  const categories = ['الكل', 'مغامرات وبناء', 'ذكاء وتحدي', 'استراتيجية', 'ألعاب لوحية'];

  const filteredGames =
    selectedCategory === 'الكل'
      ? SHAHAD_GAMES_REGISTRY
      : SHAHAD_GAMES_REGISTRY.filter((g) => g.category === selectedCategory);

  const handleOpenGame = (game: ShahadGameEntry) => {
    if (game.id === 'minecraft') {
      setActiveRoomCode(undefined);
      setShowMinecraftModal(true);
    } else {
      setRulesToastGame(game);
    }
  };

  const handleBotSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    const match = handleTelegramGroupBotMessage(botCommandInput, false);
    if (match) {
      setBotResponseMsg(
        `🤖 ${TELEGRAM_BOT_HANDLE}: تم إنشاء تحدي "${match.matchedGame.titleAr}"! كود الغرفة: ${match.roomCode}`
      );
      if (match.matchedGame.id === 'minecraft') {
        setActiveRoomCode(match.roomCode);
        setShowMinecraftModal(true);
      }
    } else {
      setBotResponseMsg(
        `🤖 ${TELEGRAM_BOT_HANDLE}: اكتب "ماين كرافت" أو "ماينكرافت" أو "minecraft" لبدء جلسة جماعية!`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F9FF] text-[#1E293B] pb-12" dir="rtl">
      {/* Platform Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-[#1E293B]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#2DC4F6] border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] flex items-center justify-center text-white">
              <Gamepad2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-black text-lg sm:text-xl text-[#1E293B] leading-tight">
                  ألعاب شهد
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-[#FACC15] border border-[#1E293B] text-[10px] font-black">
                  SHAHAD GAMES
                </span>
              </div>
              <p className="text-xs font-bold text-slate-500">
                منصة الألعاب السحابية والتحديات الجماعية • {TELEGRAM_BOT_HANDLE}
              </p>
            </div>
          </div>

          {/* Authenticated Telegram Player Badge */}
          <div className="flex items-center gap-2.5 bg-sky-50 px-3 py-1.5 rounded-2xl border-2 border-[#1E293B]">
            {player.photo_url ? (
              <img
                src={player.photo_url}
                alt={player.first_name}
                className="w-8 h-8 rounded-full border border-[#1E293B] object-cover"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#2DC4F6] border border-[#1E293B] flex items-center justify-center text-white font-black text-sm">
                {player.first_name.charAt(0)}
              </div>
            )}
            <div className="text-right">
              <div className="font-extrabold text-xs text-[#1E293B] leading-none">
                {player.first_name}
              </div>
              <div className="text-[10px] font-bold text-emerald-600 mt-0.5">
                {player.isTelegramAuthenticated ? 'متصل عبر تيليجرام' : 'جاهز للعب'}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-6">
        {/* Dynamic Platform Counters Banner */}
        <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-white border-2 border-[#1E293B] rounded-2xl p-3.5 shadow-[0_4px_0_#1E293B] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2DC4F6]/20 border-2 border-[#1E293B] flex items-center justify-center text-[#0284C7]">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-black text-[#1E293B] leading-none">{soloCount}</div>
              <div className="text-xs font-extrabold text-slate-600 mt-1">لعبة فردية</div>
            </div>
          </div>

          <div className="bg-white border-2 border-[#1E293B] rounded-2xl p-3.5 shadow-[0_4px_0_#1E293B] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FACC15]/30 border-2 border-[#1E293B] flex items-center justify-center text-amber-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-black text-[#1E293B] leading-none">{multiCount}</div>
              <div className="text-xs font-extrabold text-slate-600 mt-1">غرف جماعية</div>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-gradient-to-l from-[#2DC4F6] to-[#38BDF8] border-2 border-[#1E293B] rounded-2xl p-3.5 shadow-[0_4px_0_#1E293B] text-white flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold opacity-90">إصدار جديد حصري</div>
              <div className="text-base font-black">ماين كرافت 3D مفتوحة!</div>
            </div>
            <button
              onClick={() => {
                setActiveRoomCode(undefined);
                setShowMinecraftModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#FACC15] text-[#1E293B] font-black text-xs border-2 border-[#1E293B] shadow-[0_2px_0_#1E293B]"
            >
              العب الآن
            </button>
          </div>
        </section>

        {/* Category Filter Bar */}
        <section className="flex items-center gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-2xl border-2 border-[#1E293B] font-extrabold text-xs sm:text-sm whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-[#2DC4F6] text-white shadow-[0_3px_0_#1E293B]'
                  : 'bg-white text-[#1E293B] hover:bg-sky-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </section>

        {/* Main Games Grid ("الألعاب") */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-black text-[#1E293B] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#2DC4F6]" />
              <span>الألعاب ({filteredGames.length})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
            {filteredGames.map((game) => {
              const isMinecraft = game.id === 'minecraft';
              return (
                <article
                  key={game.id}
                  onClick={() => handleOpenGame(game)}
                  className={`group cursor-pointer bg-white border-2 border-[#1E293B] rounded-2xl overflow-hidden shadow-[0_5px_0_#1E293B] hover:-translate-y-0.5 transition-all flex flex-col ${
                    isMinecraft ? 'sm:col-span-2 ring-4 ring-[#2DC4F6]/25' : ''
                  }`}
                >
                  {/* Card Thumbnail */}
                  <div
                    className={`relative w-full border-b-2 border-[#1E293B] overflow-hidden ${
                      isMinecraft ? 'h-48 sm:h-60' : 'h-36'
                    }`}
                  >
                    {isMinecraft ? (
                      <MinecraftCardCover />
                    ) : (
                      <div
                        className="w-full h-full flex flex-col items-center justify-center p-4 text-white"
                        style={{ backgroundColor: game.accentColor }}
                      >
                        <Trophy className="w-10 h-10 mb-2 drop-shadow" />
                        <span className="font-black text-xl tracking-wide">{game.titleAr}</span>
                        <span className="text-xs font-bold opacity-90">{game.titleEn}</span>
                      </div>
                    )}

                    {/* Top Category Pill */}
                    <div className="absolute top-3 right-3 px-3 py-1 rounded-xl bg-white/95 border-2 border-[#1E293B] text-xs font-black text-[#1E293B] shadow-[0_2px_0_#1E293B]">
                      {game.category}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-black text-lg text-[#1E293B]">{game.titleAr}</h3>
                        <span className="text-xs font-bold text-slate-400">({game.titleEn})</span>
                      </div>
                      <p className="text-xs font-bold text-slate-600 mt-1 line-clamp-2">
                        {game.rulesSummaryAr}
                      </p>
                      <div className="flex items-center gap-2 mt-2.5 text-[11px] font-extrabold text-slate-700">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 border border-[#1E293B]">
                          {game.minPlayers}–{game.maxPlayers} لاعبين
                        </span>
                        {game.supportsSolo && (
                          <span className="px-2 py-0.5 rounded-lg bg-sky-100 border border-[#1E293B]">
                            فردي
                          </span>
                        )}
                        {game.supportsMultiplayerRooms && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 border border-[#1E293B]">
                            غرف جماعية
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenGame(game);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#FACC15] hover:brightness-105 text-[#1E293B] font-black text-xs sm:text-sm border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] flex items-center gap-1.5"
                      >
                        <Play className="w-4 h-4 fill-[#1E293B]" />
                        <span>العب</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRulesToastGame(game);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#2DC4F6] text-white font-extrabold text-[11px] border-2 border-[#1E293B] shadow-[0_2px_0_#1E293B]"
                      >
                        اشرح اللعبة ☀️
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Telegram Group Bot (@UT10_BOT) Challenge Launcher */}
        <section className="bg-white border-2 border-[#1E293B] rounded-2xl p-4 shadow-[0_4px_0_#1E293B] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#2DC4F6]" />
              <h3 className="font-black text-sm sm:text-base text-[#1E293B]">
                تحدي مجموعات تيليجرام ({TELEGRAM_BOT_HANDLE})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-slate-500">
              الكلمات المفتاحية: ماين كرافت • ماينكرافت • minecraft
            </span>
          </div>

          <form onSubmit={handleBotSimulate} className="flex gap-2">
            <input
              type="text"
              value={botCommandInput}
              onChange={(e) => setBotCommandInput(e.target.value)}
              placeholder='اكتب "ماين كرافت" لبدء تحدي جماعي...'
              className="flex-1 px-3 py-2 rounded-xl border-2 border-[#1E293B] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#2DC4F6]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#2DC4F6] text-white font-black text-xs sm:text-sm border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>إرسال للبوت</span>
            </button>
          </form>

          {botResponseMsg && (
            <div className="p-2.5 rounded-xl bg-sky-50 border border-[#1E293B] text-xs font-extrabold text-[#1E293B]">
              {botResponseMsg}
            </div>
          )}
        </section>
      </main>

      {/* "اشرح اللعبة ☀️" Modal Toast */}
      {rulesToastGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setRulesToastGame(null)}
        >
          <div
            className="max-w-md w-full bg-white border-2 border-[#1E293B] rounded-2xl p-5 shadow-[0_6px_0_#1E293B] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-base text-[#1E293B]">
                <Info className="w-5 h-5 text-[#2DC4F6]" />
                <span>اشرح اللعبة ☀️ — {rulesToastGame.titleAr}</span>
              </div>
            </div>
            <p className="text-sm font-bold text-slate-700 leading-relaxed bg-sky-50 p-3 rounded-xl border border-[#1E293B]">
              {rulesToastGame.id === 'minecraft'
                ? MINECRAFT_RULES_SUMMARY_AR
                : rulesToastGame.rulesSummaryAr}
            </p>
            <div className="flex justify-end gap-2">
              {rulesToastGame.id === 'minecraft' && (
                <button
                  onClick={() => {
                    setRulesToastGame(null);
                    setShowMinecraftModal(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#1E293B] font-black text-xs border-2 border-[#1E293B]"
                >
                  افتح اللعبة الآن
                </button>
              )}
              <button
                onClick={() => setRulesToastGame(null)}
                className="px-4 py-2 rounded-xl bg-[#2DC4F6] text-white font-black text-xs border-2 border-[#1E293B]"
              >
                حسناً
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minecraft Mode Selection Modal */}
      {showMinecraftModal && (
        <MinecraftModeModal
          player={player}
          initialRoomCode={activeRoomCode}
          onClose={() => setShowMinecraftModal(false)}
          onLaunchGame={(config) => {
            setShowMinecraftModal(false);
            onLaunchMinecraft(config);
          }}
        />
      )}
    </div>
  );
};
