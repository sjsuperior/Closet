import { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import {
  COLOR_SWATCHES,
  COLORS,
  FIT_OPTIONS,
  STYLES,
  type StyleProfile,
} from '../types/wardrobe';

interface StyleProfileViewProps {
  profile: StyleProfile;
  onSaveProfile: (profile: StyleProfile) => void;
}

export function StyleProfileView({ profile, onSaveProfile }: StyleProfileViewProps) {
  const [draft, setDraft] = useState<StyleProfile>(profile);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const toggleListItem = (field: 'favoriteColors' | 'preferredStyles' | 'preferredFits', value: string) => {
    const current = draft[field];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    setDraft({ ...draft, [field]: next });
    setSaved(false);
  };

  const handleSave = () => {
    onSaveProfile({
      ...draft,
      displayName: draft.displayName.trim(),
      inspirations: draft.inspirations.trim(),
      dislikes: draft.dislikes.trim(),
      city: draft.city.trim(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2600);
  };

  return (
    <div className="max-w-3xl space-y-6 animate-panel-in">
      <div className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-7">
        <div className="border-b border-[#E5E5E2] pb-4">
          <h2 className="font-editorial text-3xl font-medium text-[#141413]">Personal Style Profile</h2>
          <p className="text-sm text-[#5C5C58] mt-1">
            Your Smart Stylist uses these preferences every time it recommends outfits from your closet.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">
              Your Name <span className="text-[#8C8C87] font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={draft.displayName}
              onChange={(e) => {
                setDraft({ ...draft, displayName: e.target.value });
                setSaved(false);
              }}
              placeholder="e.g., Jordan"
              className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">
              Default City for Weather <span className="text-[#8C8C87] font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={draft.city}
              onChange={(e) => {
                setDraft({ ...draft, city: e.target.value });
                setSaved(false);
              }}
              placeholder="e.g., Portland, OR"
              className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
            />
          </label>
        </div>

        {/* Favorite Colors */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[#141413]">Favorite Colors</h3>
            <p className="text-xs text-[#757570]">Select the tones you reach for most often.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((color) => {
              const active = draft.favoriteColors.includes(color);
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => toggleListItem('favoriteColors', color)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: COLOR_SWATCHES[color] || '#999' }}
                    aria-hidden="true"
                  />
                  {color}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Clothing Styles */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[#141413]">Preferred Clothing Styles</h3>
            <p className="text-xs text-[#757570]">Choose any aesthetics that feel like you.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {STYLES.map((style) => {
              const active = draft.preferredStyles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => toggleListItem('preferredStyles', style)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                  }`}
                >
                  {style}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Fits */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[#141413]">Preferred Fits</h3>
            <p className="text-xs text-[#757570]">How do you like your garments to drape or sit?</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {FIT_OPTIONS.map((fit) => {
              const active = draft.preferredFits.includes(fit);
              return (
                <button
                  key={fit}
                  type="button"
                  onClick={() => toggleListItem('preferredFits', fit)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                  }`}
                >
                  {fit}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="block text-sm font-semibold text-[#141413] mb-1">Style Inspirations</span>
          <span className="block text-xs text-[#757570] mb-2">
            Mention icons, brands, eras, or moods (e.g., Parisian effortless chic, 90s tailoring, quiet coastal tones).
          </span>
          <textarea
            rows={3}
            value={draft.inspirations}
            onChange={(e) => {
              setDraft({ ...draft, inspirations: e.target.value });
              setSaved(false);
            }}
            placeholder="Describe what inspires your best outfits..."
            className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none resize-none"
          />
        </label>

        <label className="block">
          <span className="block text-sm font-semibold text-[#141413] mb-1">Fashion Dislikes &amp; Things to Avoid</span>
          <span className="block text-xs text-[#757570] mb-2">
            Tell the stylist what to avoid (e.g., tight turtlenecks, loud animal prints, heels, bright neon).
          </span>
          <textarea
            rows={3}
            value={draft.dislikes}
            onChange={(e) => {
              setDraft({ ...draft, dislikes: e.target.value });
              setSaved(false);
            }}
            placeholder="Anything you never want recommended..."
            className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none resize-none"
          />
        </label>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E5E2]">
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3C6A4E]">
              <Check className="w-4 h-4" />
              Preferences saved
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
          >
            Save Style Profile
          </button>
        </div>
      </div>
    </div>
  );
}
