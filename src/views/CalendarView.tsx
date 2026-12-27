import { useMemo, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Check, Plus, Trash2 } from 'lucide-react';
import {
  formatHumanDate,
  formatLocalDateKey,
  generateId,
  getAllItemIdsFromOutfit,
  type CalendarEntry,
  type ClothingItem,
  type Outfit,
} from '../types/wardrobe';
import { OutfitCollage } from '../components/OutfitCollage';

interface CalendarViewProps {
  items: ClothingItem[];
  outfits: Outfit[];
  entries: CalendarEntry[];
  preselectedOutfitId: string | null;
  onClearPreselectedOutfit: () => void;
  onAddEntry: (entry: CalendarEntry) => void;
  onToggleWorn: (entryId: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  items,
  outfits,
  entries,
  preselectedOutfitId,
  onClearPreselectedOutfit,
  onAddEntry,
  onToggleWorn,
  onDeleteEntry,
}: CalendarViewProps) {
  const today = new Date();
  const todayKey = formatLocalDateKey(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [chosenOutfitId, setChosenOutfitId] = useState(preselectedOutfitId || outfits[0]?.id || '');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (preselectedOutfitId) {
      setChosenOutfitId(preselectedOutfitId);
      onClearPreselectedOutfit();
    }
  }, [preselectedOutfitId, onClearPreselectedOutfit]);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const outfitsById = useMemo(() => new Map(outfits.map((o) => [o.id, o])), [outfits]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of entries) {
      const list = map.get(entry.date) || [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return map;
  }, [entries]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateKey: string; day: number } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = formatLocalDateKey(new Date(viewYear, viewMonth, d));
      cells.push({ dateKey, day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthEntries = entries.filter((e) => e.date.startsWith(monthPrefix));
  const wornCountMonth = monthEntries.filter((e) => e.worn).length;

  const selectedDayEntries = entriesByDate.get(selectedDate) || [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePlan = () => {
    if (!chosenOutfitId || !outfitsById.has(chosenOutfitId)) return;
    onAddEntry({
      id: generateId('cal'),
      date: selectedDate,
      outfitId: chosenOutfitId,
      worn: false,
      notes: note.trim(),
      createdAt: new Date().toISOString(),
    });
    setNote('');
  };

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Summary metrics */}
      <div className="grid grid-cols-3 gap-4 max-w-2xl">
        <div className="bg-white border border-[#E5E5E2] rounded-xl px-4 py-3.5">
          <div className="text-2xl font-semibold text-[#141413] tabular-nums">{monthEntries.length}</div>
          <div className="text-xs text-[#757570] mt-0.5">Planned this month</div>
        </div>
        <div className="bg-white border border-[#E5E5E2] rounded-xl px-4 py-3.5">
          <div className="text-2xl font-semibold text-[#141413] tabular-nums">{wornCountMonth}</div>
          <div className="text-xs text-[#757570] mt-0.5">Worn this month</div>
        </div>
        <div className="bg-white border border-[#E5E5E2] rounded-xl px-4 py-3.5">
          <div className="text-2xl font-semibold text-[#141413] tabular-nums">
            {entries.filter((e) => e.worn).length}
          </div>
          <div className="text-xs text-[#757570] mt-0.5">Total worn logged</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <div className="bg-white border border-[#E5E5E2] rounded-xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-editorial text-2xl font-medium text-[#141413]">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrevMonth}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-[#E5E5E2] text-[#141413] hover:bg-[#F0F0EE] transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  setSelectedDate(todayKey);
                }}
                className="px-3 h-[38px] text-xs font-medium rounded-lg border border-[#E5E5E2] text-[#141413] hover:bg-[#F0F0EE] transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-[#E5E5E2] text-[#141413] hover:bg-[#F0F0EE] transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAYS.map((day) => (
              <div key={day} className="text-center text-[11px] font-medium text-[#757570] py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="aspect-square" />;
              }
              const dayEntries = entriesByDate.get(cell.dateKey) || [];
              const hasWorn = dayEntries.some((e) => e.worn);
              const hasPlanned = dayEntries.length > 0;
              const isSelected = cell.dateKey === selectedDate;
              const isToday = cell.dateKey === todayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateKey)}
                  className={`aspect-square rounded-lg border p-1.5 flex flex-col items-center justify-between transition-colors ${
                    isSelected
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : isToday
                        ? 'bg-[#F0F0EE] text-[#141413] border-[#141413]'
                        : 'bg-white text-[#141413] border-[#F0F0EE] hover:border-[#C7C7C2]'
                  }`}
                >
                  <span className="text-xs font-medium tabular-nums">{cell.day}</span>
                  {hasPlanned ? (
                    <span
                      className={`text-[10px] leading-none tabular-nums ${
                        isSelected
                          ? 'text-white/85'
                          : hasWorn
                            ? 'text-[#6B2737] font-semibold'
                            : 'text-[#5C5C58]'
                      }`}
                    >
                      {hasWorn ? 'Worn' : `${dayEntries.length}`}
                    </span>
                  ) : (
                    <span className="h-2" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Planner Panel */}
        <div className="bg-white border border-[#E5E5E2] rounded-xl p-5 space-y-5">
          <div className="border-b border-[#E5E5E2] pb-3">
            <p className="text-xs text-[#757570]">Selected date</p>
            <h3 className="font-editorial text-2xl font-medium text-[#141413] mt-0.5">
              {formatHumanDate(selectedDate)}
            </h3>
          </div>

          {/* Assigned Outfits for this date */}
          {selectedDayEntries.length > 0 ? (
            <div className="space-y-4">
              {selectedDayEntries.map((entry) => {
                const outfit = outfitsById.get(entry.outfitId);
                if (!outfit) return null;
                const outfitItems = getAllItemIdsFromOutfit(outfit)
                  .map((id) => itemsById.get(id))
                  .filter((i): i is ClothingItem => Boolean(i));

                return (
                  <div
                    key={entry.id}
                    className="border border-[#E5E5E2] rounded-xl overflow-hidden bg-[#F8F8F7]"
                  >
                    <OutfitCollage items={outfitItems} className="aspect-[16/10] w-full" />
                    <div className="p-3.5 space-y-2.5 bg-white">
                      <div>
                        <p className="text-[11px] text-[#757570]">
                          {outfit.occasion}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          {outfit.season}
                        </p>
                        <h4 className="font-editorial text-xl font-medium text-[#141413]">{outfit.name}</h4>
                        {entry.notes && (
                          <p className="text-xs text-[#5C5C58] mt-1">{entry.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0F0EE]">
                        <button
                          type="button"
                          onClick={() => onToggleWorn(entry.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                            entry.worn
                              ? 'bg-[#6B2737] text-white border-[#6B2737]'
                              : 'bg-white text-[#141413] border-[#E5E5E2] hover:border-[#141413]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {entry.worn ? 'Marked as worn' : 'Mark as worn'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          className="p-1.5 text-[#757570] hover:text-[#6B2737] transition-colors"
                          aria-label="Remove planned outfit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#757570] py-4 border border-dashed border-[#E5E5E2] rounded-lg text-center">
              No outfit planned for this date yet.
            </p>
          )}

          {/* Plan New Outfit Form */}
          <div className="border-t border-[#E5E5E2] pt-4 space-y-3">
            <h4 className="text-xs font-semibold text-[#141413]">Plan an Outfit</h4>
            {outfits.length === 0 ? (
              <p className="text-xs text-[#757570]">
                Save an outfit in the Outfit Builder or AI Stylist first to assign it to a date.
              </p>
            ) : (
              <>
                <select
                  value={chosenOutfitId}
                  onChange={(e) => setChosenOutfitId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                >
                  {outfits.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.occasion})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note (e.g., Dinner at 7pm, pack umbrella)"
                  className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                />
                <button
                  type="button"
                  onClick={handlePlan}
                  disabled={!chosenOutfitId}
                  className="w-full py-2.5 px-4 flex items-center justify-center gap-1.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Assign to Date
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
