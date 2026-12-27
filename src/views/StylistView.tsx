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
import { OutfitCollage } from '../components/OutfitCollage';
import { GarmentImage } from '../components/GarmentImage';

interface StylistViewProps {
  items: ClothingItem[];
  wearCounts: Record<string, number>;
  styleProfile: StyleProfile;
  messages: StylistMessage[];
  attachedItemIds: string[];
  pendingPrompt: string | null;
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
  onClearPendingPrompt,
  onClearAttached,
  onAppendMessages,
  onMarkOutfitSaved,
  onClearHistory,
  onSaveOutfit,
  onOpenInBuilder,
  onPlanOutfit,
}: StylistViewProps) {
  const [input, setInput] = useState('');
  const [weatherInput, setWeatherInput] = useState('');
  const [cityLookup, setCityLookup] = useState(styleProfile.city || '');
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const attachedItems = useMemo(
    () =>
      attachedItemIds
        .map((id) => itemsById.get(id))
        .filter((i): i is ClothingItem => Boolean(i)),
    [attachedItemIds, itemsById]
  );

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
  }, [messages.length]);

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

  const sendMessage = (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt) return;
    if (!textOverride) setInput('');

    const userMsg: StylistMessage = {
      id: generateId('msg'),
      role: 'user',
      text: prompt,
      weatherUsed: weatherInput.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const result = generateLocalStylingRecommendations({
      message: prompt,
      wardrobe: items,
      styleProfile,
      wearCounts,
      weather: weatherInput,
      attachedItemIds,
    });

    const assistantMsg: StylistMessage = {
      id: generateId('msg'),
      role: 'assistant',
      text: result.reply,
      outfits: result.outfits,
      createdAt: new Date().toISOString(),
    };

    onAppendMessages([userMsg, assistantMsg]);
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

  return (
    <div className="flex flex-col gap-5 animate-panel-in max-w-5xl">
      {/* Free Offline Engine Notice + Optional Weather Lookup */}
      <div className="bg-white border border-[#E5E5E2] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#141413]">
            <CloudSun className="w-4 h-4 text-[#5C5C58]" />
            <span>Weather Context (optional · free lookup via Open-Meteo)</span>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 text-xs text-[#757570] hover:text-[#6B2737] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear history
            </button>
          )}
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

        <p className="text-[11px] text-[#757570] border-t border-[#F0F0EE] pt-2.5 leading-relaxed">
          Runs 100% free &amp; offline in your browser using color harmony, seasonality, formality, and your Style Profile — no cloud AI, server, or API key required.
        </p>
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
      <div className="space-y-6 min-h-[300px]">
        {messages.length === 0 ? (
          <div className="bg-white border border-[#E5E5E2] rounded-xl p-8 text-center space-y-5">
            <div>
              <h2 className="font-editorial text-3xl font-medium text-[#141413]">
                What are you dressing for?
              </h2>
              <p className="text-sm text-[#5C5C58] mt-1.5 max-w-lg mx-auto">
                Every outfit is paired strictly from the{' '}
                <span className="tabular-nums font-medium text-[#141413]">{items.length}</span>{' '}
                piece{items.length === 1 ? '' : 's'} currently in your closet — never invented items.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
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
                {msg.weatherUsed && (
                  <p className="text-[11px] text-white/70 mt-1.5">Weather: {msg.weatherUsed}</p>
                )}
              </div>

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
        <div ref={endRef} />
      </div>

      {/* Prompt Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex gap-2.5 items-center bg-white border border-[#E5E5E2] rounded-xl p-2 sticky bottom-16 lg:bottom-4 shadow-sm"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for an outfit (e.g., 'Create a casual outfit for dinner')..."
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent outline-none placeholder:text-[#8C8C87]"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="min-w-[44px] h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Style</span>
        </button>
      </form>
    </div>
  );
}
