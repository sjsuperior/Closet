import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  CloudSun,
  Layers,
  Bookmark,
  Check,
  Trash2,
  X,
  Calendar,
  ImagePlus,
  Loader2,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import {
  type ClothingItem,
  type StyleProfile,
  type StylistMessage,
  type StylistRecommendedOutfit,
  generateId,
  itemIdsToSlots,
  type Outfit,
} from '../types/wardrobe';
import { generateLocalStylingRecommendations } from '../lib/localStylist';
import { fetchFreeWeatherByCity } from '../lib/weather';
import { compressImageFile } from '../lib/imageUtils';
import {
  selectRelevantWardrobeSubset,
  workerAnalyzeInspiration,
  workerRecommendOutfits,
  workerStyleChat,
  type AIConnectionConfig,
} from '../lib/aiWorkerClient';
import { OutfitCollage } from '../components/OutfitCollage';
import { GarmentImage } from '../components/GarmentImage';

interface StylistViewProps {
  items: ClothingItem[];
  wearCounts: Record<string, number>;
  styleProfile: StyleProfile;
  messages: StylistMessage[];
  attachedItemIds: string[];
  pendingPrompt: string | null;
  aiConfig: AIConnectionConfig | null;
  onOpenAIConnection: () => void;
  onClearPendingPrompt: () => void;
  onClearAttached: () => void;
  onAppendMessages: (msgs: StylistMessage[]) => void;
  onMarkOutfitSaved: (messageId: string, recIndex: number, outfitId: string) => void;
  onClearHistory: () => void;
  onSaveOutfit: (outfit: Outfit) => void;
  onOpenInBuilder: (itemIds: string[], title?: string) => void;
  onPlanOutfit: (outfitId: string) => void;
}

export function StylistView({
  items,
  wearCounts,
  styleProfile,
  messages,
  attachedItemIds,
  pendingPrompt,
  aiConfig,
  onOpenAIConnection,
  onClearPendingPrompt,
  onClearAttached,
  onAppendMessages,
  onMarkOutfitSaved,
  onClearHistory,
  onSaveOutfit,
  onOpenInBuilder,
  onPlanOutfit,
}: StylistViewProps) {
  const inspirationInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<'offline' | 'qwen'>(aiConfig ? 'qwen' : 'offline');
  const [aiTask, setAiTask] = useState<'recommend_outfits' | 'style_chat'>('recommend_outfits');
  const [matchWardrobeOnInspo, setMatchWardrobeOnInspo] = useState(true);

  const [input, setInput] = useState('');
  const [weatherInput, setWeatherInput] = useState('');
  const [cityLookup, setCityLookup] = useState(styleProfile.city || '');
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const attachedItems = useMemo(
    () =>
      attachedItemIds
        .map((id) => itemsById.get(id))
        .filter((i): i is ClothingItem => Boolean(i)),
    [attachedItemIds, itemsById]
  );

  // Automatically revert to offline mode if user disconnects
  useEffect(() => {
    if (!aiConfig && mode === 'qwen') {
      setMode('offline');
    }
  }, [aiConfig, mode]);

  const suggestions = useMemo(() => {
    const sampleBoot = items.find((i) => i.category === 'Shoes');
    const sampleOuter = items.find((i) => i.category === 'Outerwear');
    const list = [
      'Create a casual outfit for dinner.',
      sampleBoot ? `Style my ${sampleBoot.name.toLowerCase()}.` : 'Create a minimalist outfit.',
      'Give me five summer outfits.',
      sampleOuter
        ? `Make an outfit around my ${sampleOuter.name.toLowerCase()}.`
        : 'Create a smart casual work outfit.',
      'Create a minimalist outfit.',
    ];
    return Array.from(new Set(list)).slice(0, 5);
  }, [items]);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onClearPendingPrompt();
    }
  }, [pendingPrompt, onClearPendingPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const handleLookupWeather = async () => {
    setLoadingWeather(true);
    setWeatherError(null);
    try {
      const result = await fetchFreeWeatherByCity(cityLookup);
      setWeatherInput(result.summary);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to reach weather service.');
    } finally {
      setLoadingWeather(false);
    }
  };

  const runOfflineFallback = (prompt: string, weatherText: string, notePrefix?: string) => {
    const result = generateLocalStylingRecommendations({
      message: prompt,
      wardrobe: items,
      styleProfile,
      wearCounts,
      weather: weatherText,
      attachedItemIds,
    });
    const assistantMsg: StylistMessage = {
      id: generateId('msg'),
      role: 'assistant',
      text: notePrefix ? `${notePrefix} ${result.reply}` : result.reply,
      outfits: result.outfits,
      source: 'offline',
      createdAt: new Date().toISOString(),
    };
    return assistantMsg;
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;
    if (!textOverride) setInput('');
    setApiError(null);

    const userMsg: StylistMessage = {
      id: generateId('msg'),
      role: 'user',
      text: prompt,
      weatherUsed: weatherInput.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    if (mode === 'offline' || !aiConfig) {
      onAppendMessages([userMsg, runOfflineFallback(prompt, weatherInput)]);
      return;
    }

    setSending(true);
    try {
      const relevantSubset = selectRelevantWardrobeSubset(items, prompt, attachedItemIds, 35);

      if (aiTask === 'style_chat') {
        const res = await workerStyleChat(aiConfig, {
          message: prompt,
          styleProfile,
          weather: weatherInput.trim(),
          wardrobeSubset: relevantSubset,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        });
        onAppendMessages([
          userMsg,
          {
            id: generateId('msg'),
            role: 'assistant',
            text: res.reply,
            tips: res.tips,
            source: 'qwen',
            createdAt: new Date().toISOString(),
          },
        ]);
      } else {
        const res = await workerRecommendOutfits(aiConfig, {
          message: prompt,
          styleProfile,
          weather: weatherInput.trim(),
          wardrobeSubset: relevantSubset,
          currentOutfitItemIds: attachedItemIds,
        });
        onAppendMessages([
          userMsg,
          {
            id: generateId('msg'),
            role: 'assistant',
            text: res.reply,
            outfits: res.outfits,
            source: 'qwen',
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Unable to reach your AI Worker.';
      setApiError(`${errText} Showing free offline suggestions instead.`);
      onAppendMessages([
        userMsg,
        runOfflineFallback(prompt, weatherInput, '(AI unavailable — used offline stylist.)'),
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleInspirationFile = async (file: File | null) => {
    if (!file) return;
    if (!aiConfig) {
      onOpenAIConnection();
      return;
    }
    if (!file.type.startsWith('image/')) {
      setApiError('Please select a JPG, PNG, or WebP inspiration photo.');
      return;
    }
    setApiError(null);
    setSending(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      const subset = matchWardrobeOnInspo
        ? selectRelevantWardrobeSubset(items, input || 'outfit', attachedItemIds, 30)
        : [];

      const analysis = await workerAnalyzeInspiration(aiConfig, compressed, subset);
      onAppendMessages([
        {
          id: generateId('msg'),
          role: 'user',
          text: `Analyzed inspiration photo: ${file.name}`,
          createdAt: new Date().toISOString(),
        },
        {
          id: generateId('msg'),
          role: 'assistant',
          text: `Outfit breakdown: ${analysis.overallVibe}`,
          inspiration: analysis,
          source: 'qwen',
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Could not analyze that inspiration photo right now.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSaveRec = (messageId: string, recIndex: number, rec: StylistRecommendedOutfit): string => {
    const now = new Date().toISOString();
    const newOutfit: Outfit = {
      id: generateId('outfit'),
      name: rec.title,
      slots: itemIdsToSlots(rec.itemIds, items),
      season: rec.season,
      occasion: rec.occasion,
      notes: rec.stylingNote,
      favorite: false,
      collectionIds: [],
      createdAt: now,
      updatedAt: now,
    };
    onSaveOutfit(newOutfit);
    onMarkOutfitSaved(messageId, recIndex, newOutfit.id);
    return newOutfit.id;
  };

  const relevantCountPreview = Math.min(items.length, 35);

  return (
    <div className="flex flex-col gap-5 animate-panel-in max-w-5xl">
      {/* Mode Switcher + Weather Context */}
      <div className="bg-white border border-[#E5E5E2] rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F0EE] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F0F0EE] rounded-lg">
              <button
                type="button"
                onClick={() => setMode('offline')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'offline'
                    ? 'bg-white text-[#141413] shadow-sm'
                    : 'text-[#5C5C58] hover:text-[#141413]'
                }`}
              >
                Offline Stylist
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!aiConfig) {
                    onOpenAIConnection();
                    return;
                  }
                  setMode('qwen');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'qwen'
                    ? 'bg-white text-[#141413] shadow-sm'
                    : 'text-[#5C5C58] hover:text-[#141413]'
                }`}
              >
                Qwen AI
              </button>
            </div>

            {mode === 'qwen' && aiConfig && (
              <div className="inline-flex items-center gap-1 p-1 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg">
                <button
                  type="button"
                  onClick={() => setAiTask('recommend_outfits')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    aiTask === 'recommend_outfits'
                      ? 'bg-[#141413] text-white'
                      : 'text-[#5C5C58] hover:text-[#141413]'
                  }`}
                >
                  Outfit Ideas
                </button>
                <button
                  type="button"
                  onClick={() => setAiTask('style_chat')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    aiTask === 'style_chat'
                      ? 'bg-[#141413] text-white'
                      : 'text-[#5C5C58] hover:text-[#141413]'
                  }`}
                >
                  Styling Chat
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenAIConnection}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5C58] hover:text-[#141413] transition-colors whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {aiConfig ? 'AI Connected' : 'Connect AI'}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 text-xs text-[#757570] hover:text-[#6B2737] transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Optional Free Weather Row */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#141413]">
            <CloudSun className="w-4 h-4 text-[#5C5C58]" />
            <span>Weather Context (optional · free lookup via Open-Meteo)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 items-center">
            <div className="flex gap-2">
              <input
                type="text"
                value={cityLookup}
                onChange={(e) => setCityLookup(e.target.value)}
                placeholder="City for free weather (e.g., Seattle)"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              />
              <button
                type="button"
                onClick={() => void handleLookupWeather()}
                disabled={loadingWeather}
                className="px-3 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] whitespace-nowrap disabled:opacity-50 transition-colors"
              >
                {loadingWeather ? 'Checking...' : 'Get weather'}
              </button>
            </div>
            <span className="hidden md:inline text-[11px] text-[#8C8C87]">or</span>
            <input
              type="text"
              value={weatherInput}
              onChange={(e) => setWeatherInput(e.target.value)}
              placeholder="Type weather (e.g., 58°F, light rain)"
              className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
            />
          </div>
          {weatherError && <p className="text-xs text-[#6B2737]">{weatherError}</p>}
        </div>

        {/* Privacy transparency line */}
        <p className="text-[11px] text-[#757570] border-t border-[#F0F0EE] pt-2.5 leading-relaxed">
          {mode === 'qwen' && aiConfig
            ? `Qwen AI sends only your request and up to ${relevantCountPreview} relevant item labels (no clothing photos) to your private Cloudflare Worker.`
            : 'Offline mode runs 100% free inside your browser using color harmony, seasonality, and your Style Profile.'}
        </p>
      </div>

      {/* Inspiration Photo Bar (explicit opt-in) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border border-[#E5E5E2] rounded-xl">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#141413]">Outfit Inspiration Photo</p>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#757570] mt-0.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={matchWardrobeOnInspo}
              onChange={(e) => setMatchWardrobeOnInspo(e.target.checked)}
              className="rounded accent-[#141413]"
            />
            Suggest matches from my closet labels (no closet photos sent)
          </label>
        </div>
        <div>
          <input
            ref={inspirationInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleInspirationFile(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              if (!aiConfig) {
                onOpenAIConnection();
                return;
              }
              inspirationInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#141413] bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            {aiConfig ? 'Analyze Inspiration Photo' : 'Connect AI for Inspiration'}
          </button>
        </div>
      </div>

      {/* Attached Builder Outfit Context */}
      {attachedItems.length > 0 && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#F0F0EE] border border-[#E5E5E2] rounded-xl">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex -space-x-2 shrink-0">
              {attachedItems.slice(0, 4).map((item) => (
                <GarmentImage
                  key={item.id}
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-9 h-11 rounded-md border border-white"
                />
              ))}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#141413]">Attached outfit from Builder</p>
              <p className="text-[11px] text-[#5C5C58] truncate">
                {attachedItems.map((i) => i.name).join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearAttached}
            className="p-1.5 text-[#5C5C58] hover:text-[#141413]"
            aria-label="Detach outfit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Conversation Area */}
      <div className="space-y-6 min-h-[280px]">
        {messages.length === 0 ? (
          <div className="bg-white border border-[#E5E5E2] rounded-xl p-8 text-center space-y-5">
            <div>
              <h2 className="font-editorial text-3xl font-medium text-[#141413]">
                What are you dressing for?
              </h2>
              <p className="text-sm text-[#5C5C58] mt-1.5 max-w-lg mx-auto">
                Outfits are built strictly from the{' '}
                <span className="tabular-nums font-medium text-[#141413]">{items.length}</span>{' '}
                piece{items.length === 1 ? '' : 's'} currently in your closet — never invented items.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="px-3.5 py-2 text-xs font-medium text-[#141413] bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg hover:bg-[#141413] hover:text-white hover:border-[#141413] transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#141413] text-white'
                    : 'bg-white border border-[#E5E5E2] text-[#141413]'
                }`}
              >
                <p>{msg.text}</p>
                {msg.source && msg.role === 'assistant' && (
                  <p className="text-[11px] text-[#757570] mt-1.5">
                    {msg.source === 'qwen' ? 'Qwen AI via your Worker' : 'Offline Stylist'}
                  </p>
                )}
                {msg.weatherUsed && (
                  <p className="text-[11px] text-white/70 mt-1.5">Weather: {msg.weatherUsed}</p>
                )}
              </div>

              {/* Conversational AI Tips */}
              {msg.tips && msg.tips.length > 0 && (
                <ul className="mt-3 max-w-2xl bg-white border border-[#E5E5E2] rounded-xl p-4 space-y-2 text-xs text-[#5C5C58] list-disc pl-8">
                  {msg.tips.map((tip, i) => (
                    <li key={i} className="leading-relaxed">{tip}</li>
                  ))}
                </ul>
              )}

              {/* Inspiration Breakdown Card */}
              {msg.inspiration && (
                <div className="mt-3 w-full max-w-2xl bg-white border border-[#E5E5E2] rounded-xl p-5 space-y-4">
                  <div>
                    <p className="text-[11px] text-[#757570]">
                      {msg.inspiration.suitableOccasions.join(', ')}
                      {msg.inspiration.suitableSeasons.length > 0 &&
                        ` · ${msg.inspiration.suitableSeasons.join(', ')}`}
                    </p>
                    <h3 className="font-editorial text-2xl font-medium text-[#141413] mt-0.5">
                      {msg.inspiration.overallVibe}
                    </h3>
                  </div>

                  {msg.inspiration.colorPalette.length > 0 && (
                    <p className="text-xs text-[#5C5C58]">
                      Palette: <span className="text-[#141413] font-medium">{msg.inspiration.colorPalette.join(' · ')}</span>
                    </p>
                  )}

                  {msg.inspiration.keyPieces.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#F0F0EE] pt-3">
                      <p className="text-xs font-semibold text-[#141413]">Key pieces in the photo</p>
                      <ul className="space-y-1 text-xs text-[#5C5C58]">
                        {msg.inspiration.keyPieces.map((kp, i) => (
                          <li key={i}>
                            <strong className="text-[#141413] font-medium">{kp.slot}:</strong> {kp.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.inspiration.stylingDetails.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#F0F0EE] pt-3">
                      <p className="text-xs font-semibold text-[#141413]">Styling details</p>
                      <ul className="space-y-1 text-xs text-[#5C5C58] list-disc pl-5">
                        {msg.inspiration.stylingDetails.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.inspiration.matchedItemIds.length > 0 && (() => {
                    const matchedItems = msg.inspiration.matchedItemIds
                      .map((id) => itemsById.get(id))
                      .filter((i): i is ClothingItem => Boolean(i));
                    if (matchedItems.length === 0) return null;
                    return (
                      <div className="space-y-3 border-t border-[#F0F0EE] pt-3">
                        <p className="text-xs font-semibold text-[#141413]">Closest matches in your closet</p>
                        <OutfitCollage items={matchedItems} className="aspect-[16/10] w-full rounded-lg border border-[#E5E5E2]" />
                        <button
                          type="button"
                          onClick={() => onOpenInBuilder(matchedItems.map((i) => i.id))}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28]"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Open matches in Builder
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Visual Recommended Outfit Cards */}
              {msg.outfits && msg.outfits.length > 0 && (
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 mt-4">
                  {msg.outfits.map((rec, idx) => {
                    const outfitItems = rec.itemIds
                      .map((id) => itemsById.get(id))
                      .filter((i): i is ClothingItem => Boolean(i));

                    return (
                      <article
                        key={`${msg.id}-${idx}`}
                        className="bg-white border border-[#E5E5E2] rounded-xl overflow-hidden flex flex-col"
                      >
                        <OutfitCollage
                          items={outfitItems}
                          className="aspect-[4/3] w-full border-b border-[#E5E5E2]"
                        />
                        <div className="p-4 flex-1 flex flex-col space-y-3">
                          <div>
                            <p className="text-[11px] text-[#757570]">
                              {rec.occasion}
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              {rec.season}
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              {outfitItems.length} pieces
                            </p>
                            <h3 className="font-editorial text-2xl font-medium text-[#141413] leading-snug mt-0.5">
                              {rec.title}
                            </h3>
                          </div>

                          <p className="text-xs text-[#5C5C58] leading-relaxed">{rec.stylingNote}</p>

                          <div className="text-[11px] text-[#757570] border-t border-[#F0F0EE] pt-2.5">
                            {outfitItems.map((i) => i.name).join(' · ')}
                          </div>

                          {rec.missingNote && (
                            <p className="text-[11px] text-[#6B2737] bg-[#FDF2F4] px-2.5 py-1.5 rounded-md">
                              Note: {rec.missingNote}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-2 pt-2 mt-auto">
                            {rec.savedOutfitId ? (
                              <>
                                <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#3C6A4E] bg-[#F1F6F3] rounded-md">
                                  <Check className="w-3.5 h-3.5" />
                                  Saved
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onPlanOutfit(rec.savedOutfitId!)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-md hover:bg-[#F0F0EE] transition-colors"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  Plan date
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSaveRec(msg.id, idx, rec)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#141413] rounded-md hover:bg-[#2A2A28] transition-colors"
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                                Save Outfit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenInBuilder(rec.itemIds, rec.title)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-md hover:bg-[#F0F0EE] transition-colors"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              Open in Builder
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-center gap-2.5 text-xs text-[#5C5C58] px-4 py-3 bg-white border border-[#E5E5E2] rounded-xl w-fit">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Asking Qwen AI via your Worker...</span>
          </div>
        )}

        {apiError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F4] border border-[#EBCAD1] text-xs text-[#6B2737]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{apiError}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Prompt Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="flex gap-2.5 items-center bg-white border border-[#E5E5E2] rounded-xl p-2 sticky bottom-16 lg:bottom-4 shadow-sm"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            mode === 'qwen' && aiTask === 'style_chat'
              ? 'Ask a styling question (e.g., "What colors complement burgundy?")...'
              : 'Ask for an outfit (e.g., "Create a casual outfit for dinner")...'
          }
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent outline-none placeholder:text-[#8C8C87]"
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="min-w-[44px] h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Style</span>
        </button>
      </form>
    </div>
  );
}
