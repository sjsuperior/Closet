import type { ClothingItem } from '../types/wardrobe';
import { GarmentImage } from './GarmentImage';

interface OutfitCollageProps {
  items: ClothingItem[];
  className?: string;
}

export function OutfitCollage({ items, className = '' }: OutfitCollageProps) {
  if (items.length === 0) {
    return (
      <div
        className={`bg-[#F0F0EE] flex items-center justify-center text-xs text-[#757570] ${className}`}
      >
        No pieces selected
      </div>
    );
  }

  if (items.length === 1) {
    return (
      <div className={`bg-[#F0F0EE] overflow-hidden ${className}`}>
        <GarmentImage src={items[0].imageUrl} alt={items[0].name} className="w-full h-full" />
      </div>
    );
  }

  if (items.length === 2) {
    return (
      <div className={`grid grid-cols-2 gap-1 bg-white overflow-hidden ${className}`}>
        {items.map((item) => (
          <GarmentImage key={item.id} src={item.imageUrl} alt={item.name} className="w-full h-full" />
        ))}
      </div>
    );
  }

  if (items.length === 3) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 gap-1 bg-white overflow-hidden ${className}`}>
        <GarmentImage src={items[0].imageUrl} alt={items[0].name} className="row-span-2 w-full h-full" />
        <GarmentImage src={items[1].imageUrl} alt={items[1].name} className="w-full h-full" />
        <GarmentImage src={items[2].imageUrl} alt={items[2].name} className="w-full h-full" />
      </div>
    );
  }

  const shown = items.slice(0, 4);
  const extra = items.length - 4;

  return (
    <div className={`relative grid grid-cols-2 grid-rows-2 gap-1 bg-white overflow-hidden ${className}`}>
      {shown.map((item, idx) => (
        <div key={item.id} className="relative w-full h-full overflow-hidden">
          <GarmentImage src={item.imageUrl} alt={item.name} className="w-full h-full" />
          {idx === 3 && extra > 0 && (
            <div className="absolute inset-0 bg-[#141413]/55 flex items-center justify-center text-white text-sm font-medium tabular-nums">
              +{extra}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
