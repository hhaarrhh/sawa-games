import React, { useState } from 'react';
import {
  Compass,
  Users,
  Copy,
  Check,
  Sparkles,
  Shield,
  Play,
  X,
  Share2,
  Hash,
  FolderOpen,
} from 'lucide-react';
import {
  buildDirectWebRoomUrl,
  buildRoomInviteUrl,
  MINECRAFT_RULES_SUMMARY_AR,
  TelegramPlayerProfile,
} from '../platform/telegramIntegration';
import { listSavedWorlds, SavedWorldSummary } from '../games/minecraft/SaveAndMultiplayer';
import { GameModeType, DifficultyType } from '../games/minecraft/types';
import { MinecraftCardCover } from './MinecraftCardCover';

export interface LaunchMinecraftConfig {
  gameMode: GameModeType;
  difficulty: DifficultyType;
  worldId: string;
  worldName: string;
  seed: number;
  roomCode?: string;
  isMultiplayer: boolean;
}

interface MinecraftModeModalProps {
  player: TelegramPlayerProfile;
  initialRoomCode?: string;
  onClose: () => void;
  onLaunchGame: (config: LaunchMinecraftConfig) => void;
}

export const MinecraftModeModal: React.FC<MinecraftModeModalProps> = ({
  player,
  initialRoomCode,
  onClose,
  onLaunchGame,
}) => {
  const [activeTab, setActiveTab] = useState<'solo' | 'multiplayer'>(
    initialRoomCode ? 'multiplayer' : 'solo'
  );
  const [gameMode, setGameMode] = useState<GameModeType>('survival');
  const [difficulty, setDifficulty] = useState<DifficultyType>('normal');
  const [worldName, setWorldName] = useState<string>(`عالم ${player.first_name}`);
  const [seedInput, setSeedInput] = useState<string>('');
  const [showRules, setShowRules] = useState<boolean>(false);

  // Multiplayer room state
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialRoomCode) return initialRoomCode;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  });
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode || '');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const savedWorlds: SavedWorldSummary[] = listSavedWorlds();

  const parseSeed = (raw: string): number => {
    if (!raw.trim()) return Math.floor(Math.random() * 899999 + 100000);
    const num = Number(raw);
    if (!Number.isNaN(num)) return Math.floor(Math.abs(num));
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) || 123456;
  };

  const handleStartSolo = () => {
    const seed = parseSeed(seedInput);
    onLaunchGame({
      gameMode,
      difficulty,
      worldId: `world_${Date.now()}`,
      worldName: worldName.trim() || 'عالم جديد',
      seed,
      isMultiplayer: false,
    });
  };

  const handleResumeSavedWorld = (w: SavedWorldSummary) => {
    onLaunchGame({
      gameMode: w.gameMode,
      difficulty: w.difficulty,
      worldId: w.worldId,
      worldName: w.worldName,
      seed: w.seed,
      isMultiplayer: false,
    });
  };

  const handleStartMultiplayerHost = () => {
    const cleanCode = roomCode.trim().toUpperCase() || 'SHAHAD';
    let seed = 0;
    for (let i = 0; i < cleanCode.length; i++) {
      seed = seed * 37 + cleanCode.charCodeAt(i);
    }
    onLaunchGame({
      gameMode,
      difficulty,
      worldId: `room_${cleanCode}`,
      worldName: `غرفة ${cleanCode}`,
      seed: Math.abs(seed) || 777888,
      roomCode: cleanCode,
      isMultiplayer: true,
    });
  };

  const handleJoinMultiplayerRoom = () => {
    const cleanCode = (joinCodeInput || roomCode).trim().toUpperCase();
    if (!cleanCode) return;
    let seed = 0;
    for (let i = 0; i < cleanCode.length; i++) {
      seed = seed * 37 + cleanCode.charCodeAt(i);
    }
    onLaunchGame({
      gameMode: 'survival',
      difficulty: 'normal',
      worldId: `room_${cleanCode}`,
      worldName: `غرفة ${cleanCode}`,
      seed: Math.abs(seed) || 777888,
      roomCode: cleanCode,
      isMultiplayer: true,
    });
  };

  const copyToClipboard = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-xl bg-white border-2 border-[#1E293B] rounded-3xl shadow-[0_8px_0_#1E293B] overflow-hidden my-auto">
        {/* Top Cover Banner */}
        <div className="relative h-40 sm:h-48 w-full border-b-2 border-[#1E293B]">
          <MinecraftCardCover />
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="absolute top-3 left-3 w-10 h-10 rounded-xl bg-white/95 border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] flex items-center justify-center text-[#1E293B] hover:bg-red-50 active:translate-y-0.5"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>

          <button
            onClick={() => setShowRules((v) => !v)}
            className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-[#2DC4F6] text-white font-extrabold text-xs sm:text-sm border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] hover:brightness-105 active:translate-y-0.5"
          >
            اشرح اللعبة ☀️
          </button>
        </div>

        {/* Rules Drawer */}
        {showRules && (
          <div className="bg-[#E0F2FE] border-b-2 border-[#1E293B] px-4 py-3 text-sm font-bold text-[#1E293B] flex items-start gap-2.5">
            <span className="text-lg leading-none">☀️</span>
            <p className="leading-relaxed">{MINECRAFT_RULES_SUMMARY_AR}</p>
          </div>
        )}

        {/* Mode Division Tabs */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2.5 bg-slate-100 p-1.5 rounded-2xl border-2 border-[#1E293B]">
            <button
              onClick={() => setActiveTab('solo')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-extrabold text-sm transition-all ${
                activeTab === 'solo'
                  ? 'bg-[#2DC4F6] text-white border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B]'
                  : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>عالم فردي (Singleplayer)</span>
            </button>

            <button
              onClick={() => setActiveTab('multiplayer')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-extrabold text-sm transition-all ${
                activeTab === 'multiplayer'
                  ? 'bg-[#2DC4F6] text-white border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B]'
                  : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>لعب جماعي / غرف</span>
            </button>
          </div>

          {activeTab === 'solo' ? (
            <div className="space-y-4">
              {/* Survival vs Creative Selector */}
              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
                  اختر نمط اللعب:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setGameMode('survival')}
                    className={`p-3 rounded-2xl border-2 border-[#1E293B] text-right transition-all ${
                      gameMode === 'survival'
                        ? 'bg-[#FEF08A] shadow-[0_4px_0_#1E293B]'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-sm text-[#1E293B]">وضع البقاء</span>
                      <Shield className="w-4 h-4 text-emerald-600" />
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600">
                      Survival — اجمع الموارد، اصنع الأدوات، وحافظ على صحتك وطعامك
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGameMode('creative')}
                    className={`p-3 rounded-2xl border-2 border-[#1E293B] text-right transition-all ${
                      gameMode === 'creative'
                        ? 'bg-[#FEF08A] shadow-[0_4px_0_#1E293B]'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-sm text-[#1E293B]">وضع الإبداع</span>
                      <Sparkles className="w-4 h-4 text-[#2DC4F6]" />
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600">
                      Creative — طيران حر وبلوكات غير محدودة لبناء القلاع فوراً
                    </p>
                  </button>
                </div>
              </div>

              {/* World Name & Seed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    اسم العالم:
                  </label>
                  <input
                    type="text"
                    value={worldName}
                    onChange={(e) => setWorldName(e.target.value)}
                    placeholder="عالمي الجديد"
                    className="w-full px-3 py-2 rounded-xl border-2 border-[#1E293B] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#2DC4F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    بذرة العالم (Seed - اختياري):
                  </label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={seedInput}
                      onChange={(e) => setSeedInput(e.target.value)}
                      placeholder="تلقائي عشوائي"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border-2 border-[#1E293B] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#2DC4F6]"
                    />
                  </div>
                </div>
              </div>

              {/* Difficulty */}
              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  مستوى الصعوبة:
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'peaceful', label: 'مسالم' },
                      { id: 'easy', label: 'سهل' },
                      { id: 'normal', label: 'عادي' },
                      { id: 'hard', label: 'صعب' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`py-1.5 rounded-xl border-2 border-[#1E293B] text-xs font-extrabold ${
                        difficulty === d.id
                          ? 'bg-[#2DC4F6] text-white shadow-[0_2px_0_#1E293B]'
                          : 'bg-slate-50 text-slate-700'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Launch Singleplayer Button */}
              <button
                type="button"
                onClick={handleStartSolo}
                className="w-full py-3.5 rounded-2xl bg-[#FACC15] hover:brightness-105 text-[#1E293B] font-black text-base border-2 border-[#1E293B] shadow-[0_5px_0_#1E293B] active:translate-y-0.5 flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-[#1E293B]" />
                <span>ابدأ اللعب الآن ({gameMode === 'survival' ? 'البقاء' : 'الإبداع'})</span>
              </button>

              {/* Saved Worlds List */}
              {savedWorlds.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 mb-2">
                    <FolderOpen className="w-4 h-4 text-[#2DC4F6]" />
                    <span>العوالم المحفوظة ({savedWorlds.length}):</span>
                  </div>
                  <div className="space-y-2 max-h-28 overflow-y-auto pr-1">
                    {savedWorlds.map((w) => (
                      <button
                        key={w.worldId}
                        type="button"
                        onClick={() => handleResumeSavedWorld(w)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-sky-50 border-2 border-[#1E293B] text-right"
                      >
                        <div>
                          <div className="font-extrabold text-xs text-[#1E293B]">{w.worldName}</div>
                          <div className="text-[11px] text-slate-500">
                            {w.gameMode === 'survival' ? 'بقاء' : 'إبداع'} • بذرة #{w.seed}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-[#2DC4F6] text-white text-xs font-extrabold border border-[#1E293B]">
                          متابعة
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Host Room Box */}
              <div className="p-3.5 rounded-2xl bg-sky-50 border-2 border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm text-[#1E293B]">إنشاء غرفة أصدقاء (حتى 4 لاعبين)</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold border border-[#1E293B]">
                    متصل مباشر
                  </span>
                </div>

                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border-2 border-[#1E293B]">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500">كود الغرفة:</div>
                    <div className="font-mono font-black text-lg tracking-widest text-[#1E293B]">
                      {roomCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(roomCode, 'code')}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border-2 border-[#1E293B] text-xs font-extrabold flex items-center gap-1"
                    >
                      {copiedType === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'code' ? 'تم النسخ' : 'نسخ الكود'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(buildDirectWebRoomUrl(roomCode), 'link')}
                      className="px-3 py-1.5 rounded-xl bg-[#2DC4F6] text-white border-2 border-[#1E293B] text-xs font-extrabold flex items-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{copiedType === 'link' ? 'تم النسخ!' : 'رابط الدعوة'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-[11px] font-semibold text-slate-600">
                  رابط تيليجرام المباشر:{' '}
                  <span className="font-mono text-sky-700 select-all" dir="ltr">
                    {buildRoomInviteUrl(roomCode)}
                  </span>
                </p>

                <button
                  type="button"
                  onClick={handleStartMultiplayerHost}
                  className="w-full py-3 rounded-2xl bg-[#FACC15] hover:brightness-105 text-[#1E293B] font-black text-sm border-2 border-[#1E293B] shadow-[0_4px_0_#1E293B] active:translate-y-0.5 flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-[#1E293B]" />
                  <span>فتح الغرفة ودخول العالم المشترك</span>
                </button>
              </div>

              {/* Join Existing Room Box */}
              <div className="p-3.5 rounded-2xl bg-white border-2 border-[#1E293B] space-y-2.5">
                <label className="block font-black text-xs text-[#1E293B]">
                  أو انضم إلى غرفة صديق عبر الكود:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="مثال: SHAHAD"
                    className="flex-1 px-3 py-2 rounded-xl border-2 border-[#1E293B] font-mono font-black text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#2DC4F6]"
                  />
                  <button
                    type="button"
                    onClick={handleJoinMultiplayerRoom}
                    className="px-5 py-2 rounded-xl bg-[#2DC4F6] text-white font-black text-sm border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] active:translate-y-0.5"
                  >
                    انضمام
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
