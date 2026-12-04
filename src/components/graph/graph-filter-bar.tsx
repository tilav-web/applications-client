import {
  Boxes,
  CreditCard,
  Filter,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Unlink,
  X,
} from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  searchCard: string;
  onSearchChange: (val: string) => void;
  searchMatchCount?: number | null;
  riskLevel: string;
  onRiskChange: (val: string) => void;
  minAmount: number;
  onMinAmountChange: (val: number) => void;
  viewMode?: 'network' | 'diagram';
  clusteringEnabled: boolean;
  onToggleClustering: () => void;
  cardsOnly?: boolean;
  onToggleCardsOnly?: () => void;
  showIsolated?: boolean;
  isolatedCount?: number;
  onToggleShowIsolated?: () => void;
  onResetFilters: () => void;
  onRefresh?: () => void;
  isFetching?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onAddTransfer?: () => void;
}

export const GraphFilterBar: React.FC<Props> = ({
  searchCard,
  onSearchChange,
  searchMatchCount = null,
  riskLevel,
  onRiskChange,
  minAmount,
  onMinAmountChange,
  viewMode = 'network',
  clusteringEnabled,
  onToggleClustering,
  cardsOnly = false,
  onToggleCardsOnly,
  showIsolated = false,
  isolatedCount = 0,
  onToggleShowIsolated,
  onResetFilters,
  onRefresh,
  isFetching,
  isFullscreen,
  onToggleFullscreen,
  onAddTransfer,
}) => {
  return (
    <div className="bg-white border border-[#d2d6de] p-2 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Search input */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3 top-2 w-4 h-4 text-gray-400 pointer-events-none" />
          <Input
            type="text"
            value={searchCard}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Karta raqami yoki egasi bo‘yicha qidiruv..."
            className={`w-full pl-9 py-1.5 h-8 text-xs border border-gray-300 rounded-none focus-visible:ring-1 focus-visible:ring-[#2874a6] bg-white text-gray-800 ${
              searchCard.trim() ? 'pr-28' : 'pr-3'
            }`}
          />
          {searchCard.trim() && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searchMatchCount !== null && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                    searchMatchCount > 0
                      ? 'bg-blue-50 text-[#2874a6] border border-blue-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {searchMatchCount > 0 ? `${searchMatchCount} ta` : 'Topilmadi'}
                </span>
              )}
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="p-0.5 text-gray-400 hover:text-gray-700 cursor-pointer"
                title="Qidiruvni tozalash"
                aria-label="Qidiruvni tozalash"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Risk select */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={riskLevel}
            onChange={(e) => onRiskChange(e.target.value)}
            className="text-xs border border-gray-300 px-3 py-1.5 h-8 focus:outline-none focus:border-[#2874a6] bg-white text-gray-700 cursor-pointer"
          >
            <option value="ALL">Barcha rollar va kanallar</option>
            <option value="RED">🚨 Firibgar / Dropper</option>
            <option value="YELLOW">⚠️ Tranzit Vositachi</option>
            <option value="BLUE">🔷 Jabrlanuvchi</option>
            <option value="CRYPTO">🪙 Kripto / Birja</option>
            <option value="CASH">🏧 Naqdlashtirish (ATM)</option>
            <option value="PLATFORM">🌐 Onlayn Servis / Hisob</option>
          </select>
        </div>

        {/* Min amount */}
        <div className="flex items-center gap-2 text-xs text-gray-600">
          <span>Min. summa:</span>
          <select
            value={minAmount}
            onChange={(e) => onMinAmountChange(Number(e.target.value))}
            className="text-xs border border-gray-300 px-2 py-1.5 h-8 focus:outline-none focus:border-[#2874a6] bg-white text-gray-700 cursor-pointer"
          >
            <option value={0}>Barchasi (0 UZS)</option>
            <option value={1000000}>1,000,000+ UZS</option>
            <option value={5000000}>5,000,000+ UZS</option>
            <option value={15000000}>15,000,000+ UZS</option>
            <option value={30000000}>30,000,000+ UZS</option>
          </select>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {onAddTransfer && (
            <Button
              type="button"
              size="sm"
              onClick={onAddTransfer}
              className="h-8 px-2.5 text-xs font-semibold bg-[#2874a6] hover:bg-[#1f5e88] text-white rounded-none cursor-pointer gap-1"
              title="Kartadan karta, kripto-birja, naqd (ATM) yoki onlayn servisga o'tkazma qo'shish"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Oqim qo‘shish</span>
            </Button>
          )}
          {onToggleShowIsolated && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleShowIsolated}
              className={`h-8 px-2.5 text-xs font-medium border rounded-none cursor-pointer transition-colors ${
                showIsolated
                  ? 'bg-blue-50 border-blue-300 text-[#2874a6]'
                  : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'
              }`}
              title={
                showIsolated
                  ? "Hech bir o'tkazmaga bog'lanmagan yakka kartalarni yashirish"
                  : "Hech bir o'tkazmaga bog'lanmagan yakka kartalarni ko'rsatish"
              }
            >
              <Unlink className="w-3.5 h-3.5 mr-1" />
              <span>
                {showIsolated ? 'Bog‘lanmaganlar yoqilgan' : 'Bog‘lanmaganlar'}
                {isolatedCount > 0 ? ` (${isolatedCount})` : ''}
              </span>
            </Button>
          )}

          {viewMode === 'diagram' && onToggleCardsOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleCardsOnly}
              className={`h-8 px-2.5 text-xs font-medium border rounded-none cursor-pointer transition-colors ${
                cardsOnly
                  ? 'bg-blue-50 border-blue-300 text-[#2874a6]'
                  : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'
              }`}
              title="Faqat 16 xonali plastik kartalarni ko'rsatish (Kripto/ATM/Servislarni yashirish)"
            >
              <CreditCard className="w-3.5 h-3.5 mr-1" />
              <span>{cardsOnly ? 'Faqat kartalar' : 'Barcha tugunlar'}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleClustering}
              className={`h-8 px-2.5 text-xs font-medium border rounded-none cursor-pointer transition-colors ${
                clusteringEnabled
                  ? 'bg-blue-50 border-blue-300 text-[#2874a6]'
                  : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'
              }`}
              title="Jabrlanuvchi kartalarini guruhlash/ochish"
            >
              <Boxes className="w-3.5 h-3.5 mr-1" />
              <span>{clusteringEnabled ? 'Guruhlangan' : 'Guruhlash'}</span>
            </Button>
          )}

          {onRefresh && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isFetching}
              className="h-8 px-2.5 text-xs font-medium border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-none cursor-pointer gap-1"
              title="Yangilash"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#2874a6]' : ''}`}
              />
              <span className="hidden sm:inline">Yangilash</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="h-8 px-2.5 text-xs font-medium text-gray-500 hover:text-gray-900 cursor-pointer rounded-none"
            title="Filtrlarni tozalash"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>

          {onToggleFullscreen && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleFullscreen}
              className={`h-8 px-2.5 text-xs font-medium border rounded-none cursor-pointer gap-1 ${
                isFullscreen
                  ? 'bg-[#2874a6] text-white border-[#2874a6] hover:bg-[#1f5f8b]'
                  : 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50'
              }`}
              title={isFullscreen ? 'Kichraytirish (Esc)' : 'To‘liq ekranda ko‘rish'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Kichraytirish' : 'To‘liq ekran'}
              </span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
