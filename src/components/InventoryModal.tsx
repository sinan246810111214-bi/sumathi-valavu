import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CLUE_LORE, ITEM_CATALOG, JOURNAL_CATALOG } from '../game/rules';
import type {
  ClueLore,
  HudSnapshot,
  InventoryItemId,
  JournalEntryId,
} from '../game/types';

interface InventoryModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onUseSpareBattery: () => void;
  onInspectClue: (id: ClueLore['id']) => void;
  onMarkJournalRead: () => void;
}

type ModalTab = 'inventory' | 'journal';

const NOTES_ORDER: ClueLore['id'][] = [
  'clue_newspaper',
  'clue_diary',
  'clue_locket',
];

const KEYS_AND_TOOLS_ORDER: InventoryItemId[] = [
  'workshop_key',
  'spark_plug',
  'petrol_can',
  'matchbox',
];

const ALL_JOURNAL_COUNT = Object.keys(JOURNAL_CATALOG).length;

function InventoryItemGlyph({
  id,
  owned,
}: {
  id: InventoryItemId;
  owned: boolean;
}) {
  const stroke = owned ? '#f0c36d' : '#586273';
  const fill = owned ? 'rgba(240, 195, 109, 0.14)' : 'none';

  switch (id) {
    case 'clue_newspaper':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="3" width="16" height="18" rx="1" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </svg>
      );
    case 'clue_diary':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 3h11a2 2 0 012 2v14a2 2 0 01-2 2H6a1 1 0 01-1-1V4a1 1 0 011-1z" />
          <path d="M9 3v18M12 8h4M12 12h4" />
        </svg>
      );
    case 'clue_locket':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M8 3l4 5 4-5" />
          <path d="M12 8c-3.5 1-5 4-5 6.5C7 17.5 9.2 20 12 20s5-2.5 5-5.5C17 12 15.5 9 12 8z" />
        </svg>
      );
    case 'workshop_key':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M17 12v3M20 12v2" />
        </svg>
      );
    case 'spark_plug':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M10 3h4v4h-4zM8 7h8v4H8zM10 11h4v6l-2 3-2-3v-6z" />
          <path d="M12 20v2h3" />
        </svg>
      );
    case 'petrol_can':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 8l3-4h6v3h3v13a1 1 0 01-1 1H7a1 1 0 01-1-1V8z" />
          <path d="M10 12l4 4M14 12l-4 4" />
        </svg>
      );
    case 'matchbox':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="9" width="16" height="11" rx="1" />
          <path d="M12 2c1.8 2 2 3.8 0 5.5C10 5.8 10.2 4 12 2z" />
        </svg>
      );
  }
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  onClose,
  onUseSpareBattery,
  onInspectClue,
  onMarkJournalRead,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(
    hud.unreadJournalCount > 0 ? 'journal' : 'inventory'
  );
  const [selectedJournalId, setSelectedJournalId] = useState<JournalEntryId | null>(
    () =>
      hud.journalEntries.length > 0
        ? hud.journalEntries[hud.journalEntries.length - 1]
        : null
  );

  // Keep selected journal entry valid when new entries arrive
  useEffect(() => {
    if (
      hud.journalEntries.length > 0 &&
      (!selectedJournalId || !hud.journalEntries.includes(selectedJournalId))
    ) {
      setSelectedJournalId(hud.journalEntries[hud.journalEntries.length - 1]);
    }
  }, [hud.journalEntries, selectedJournalId]);

  // Clear unread journal indicator when viewing the Journal tab
  useEffect(() => {
    if (activeTab === 'journal' && hud.unreadJournalCount > 0) {
      onMarkJournalRead();
    }
  }, [activeTab, hud.unreadJournalCount, onMarkJournalRead]);

  const canRecharge = hud.spareBatteries > 0 && hud.battery < 99;
  const collectedCount = hud.inventory.length;
  const totalCount = NOTES_ORDER.length + KEYS_AND_TOOLS_ORDER.length;

  // Present unlocked journal entries newest-first so latest landmark/note is immediately readable
  const orderedEntries = [...hud.journalEntries].reverse();
  const activeJournalEntry =
    selectedJournalId && hud.journalEntries.includes(selectedJournalId)
      ? JOURNAL_CATALOG[selectedJournalId]
      : orderedEntries.length > 0
        ? JOURNAL_CATALOG[orderedEntries[0]]
        : null;

  const openNoteInJournal = (id: ClueLore['id']) => {
    if (hud.journalEntries.includes(id)) {
      setSelectedJournalId(id);
      setActiveTab('journal');
    } else {
      onInspectClue(id);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-panel-title"
      data-testid="inventory-panel"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/78 pointer-events-auto"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#0d1016] border border-amber-500/35 p-5 sm:p-7 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-amber-300/80">
              {activeTab === 'inventory'
                ? 'ഇൻവെന്ററി · INVENTORY [I]'
                : 'യാത്രാ ജേണൽ · JOURNAL [I / J]'}
            </div>
            <h2
              id="inventory-panel-title"
              className="font-display text-2xl sm:text-3xl font-bold text-[#f3ece0] mt-0.5"
            >
              {activeTab === 'inventory'
                ? 'ശേഖരിച്ച സാധനങ്ങളും കുറിപ്പുകളും'
                : 'കുറിപ്പുകളും സ്ഥല വിവരണങ്ങളും'}
            </h2>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            aria-label="അടയ്ക്കുക [I]"
            title="അടയ്ക്കുക [I]"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#0c0d10] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={2.4} />
          </button>
        </div>

        {/* Navigation Tabs: Inventory / Journal */}
        <div
          role="tablist"
          aria-label="ഇൻവെന്ററി വിഭാഗങ്ങൾ"
          className="mt-4 flex items-center gap-2 border-b border-white/10 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inventory'}
            data-testid="tab-inventory"
            onClick={(e) => {
              e.currentTarget.blur();
              setActiveTab('inventory');
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'inventory'
                ? 'bg-amber-400/20 border-amber-400/70 text-amber-100'
                : 'bg-[#090c11] border-white/10 text-[#9ca7b8] hover:border-white/25 hover:text-[#e6e0d4]'
            }`}
          >
            <span>സാധനങ്ങൾ (Inventory)</span>
            <span className="font-mono-num text-[11px] opacity-80">
              {collectedCount}/{totalCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'journal'}
            data-testid="tab-journal"
            onClick={(e) => {
              e.currentTarget.blur();
              setActiveTab('journal');
            }}
            className={`relative px-4 py-2 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'journal'
                ? 'bg-amber-400/20 border-amber-400/70 text-amber-100'
                : 'bg-[#090c11] border-white/10 text-[#9ca7b8] hover:border-white/25 hover:text-[#e6e0d4]'
            }`}
          >
            <span>ജേണൽ (Journal)</span>
            <span className="font-mono-num text-[11px] opacity-80">
              {hud.journalEntries.length}/{ALL_JOURNAL_COUNT}
            </span>
            {hud.unreadJournalCount > 0 && activeTab !== 'journal' && (
              <span
                data-testid="journal-unread-badge"
                className="min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-amber-400 text-[#0c0d10] font-mono-num text-[10px] font-bold"
              >
                {hud.unreadJournalCount}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: INVENTORY */}
        {activeTab === 'inventory' && (
          <div>
            {/* Section 1: Flashlight Power & Spare Batteries */}
            <div className="mt-5 p-4 bg-[#121721] border border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-xs text-[#cfd6e0] mb-1.5">
                    <span className="font-medium">ടോർച്ച് ബാറ്ററി ചാർജ്</span>
                    <span className="font-mono-num text-amber-200">{hud.battery}%</span>
                  </div>
                  <div className="w-full h-2 bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-150 origin-left ${
                        hud.battery < 22 ? 'bg-red-400' : 'bg-[#e6b355]'
                      }`}
                      style={{ transform: `scaleX(${hud.battery / 100})` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-[#a5b0c2]">
                    <span>കൈവശമുള്ള എക്സ്ട്രാ ബാറ്ററികൾ:</span>
                    <span
                      data-testid="inventory-spare-batteries"
                      className="font-mono-num font-semibold text-emerald-300"
                    >
                      {hud.spareBatteries}
                    </span>
                    <span className="text-[#788496]">· ഷോർട്ട്കട്ട് [B]</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canRecharge}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onUseSpareBattery();
                  }}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                    canRecharge
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30 cursor-pointer'
                      : 'bg-white/5 border-white/10 text-[#667082] cursor-not-allowed'
                  }`}
                >
                  ബാറ്ററി റീചാർജ് (+65%)
                </button>
              </div>
            </div>

            {/* Section 2: Notes & Clues */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300/85 mb-2.5">
                കുറിപ്പുകളും തെളിവുകളും (Notes & Clues)
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {NOTES_ORDER.map((id) => {
                  const owned = hud.inventory.includes(id);
                  const meta = ITEM_CATALOG[id];
                  const lore = CLUE_LORE[id];
                  return (
                    <div
                      key={id}
                      className={`flex items-start justify-between gap-3 p-3.5 border transition-colors ${
                        owned
                          ? 'bg-[#14130f] border-amber-400/40'
                          : 'bg-[#090c11] border-white/8 opacity-65'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 shrink-0 flex items-center justify-center border ${
                            owned
                              ? 'bg-amber-400/10 border-amber-400/45'
                              : 'bg-white/5 border-white/10'
                          }`}
                        >
                          <InventoryItemGlyph id={id} owned={owned} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-sm font-semibold ${
                                owned ? 'text-[#f3ece0]' : 'text-[#7b8698]'
                              }`}
                            >
                              {owned ? meta.nameMl : `${meta.shortMl} — കണ്ടെത്തിയിട്ടില്ല`}
                            </span>
                            {owned && (
                              <span className="font-mono-num text-[10px] text-amber-300/80">
                                {lore.dateLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#aeb7c4] mt-0.5 leading-relaxed">
                            {owned
                              ? meta.descriptionMl
                              : `സൂചന: ${meta.locationHintMl}`}
                          </p>
                        </div>
                      </div>

                      {owned && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            openNoteInJournal(id);
                          }}
                          className="shrink-0 px-3 py-1.5 text-xs font-medium text-amber-100 bg-amber-400/15 border border-amber-400/50 hover:bg-amber-400/25 transition-colors cursor-pointer"
                        >
                          വായിക്കുക
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Keys & Survival Gear */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300/85 mb-2.5">
                താക്കോലുകളും ഉപകരണങ്ങളും (Keys & Survival Gear)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {KEYS_AND_TOOLS_ORDER.map((id) => {
                  const owned = hud.inventory.includes(id);
                  const meta = ITEM_CATALOG[id];
                  return (
                    <div
                      key={id}
                      className={`flex items-start gap-3 p-3.5 border ${
                        owned
                          ? 'bg-[#12161e] border-amber-400/40'
                          : 'bg-[#090c11] border-white/8 opacity-65'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 shrink-0 flex items-center justify-center border ${
                          owned
                            ? 'bg-amber-400/10 border-amber-400/45'
                            : 'bg-white/5 border-white/10'
                        }`}
                      >
                        <InventoryItemGlyph id={id} owned={owned} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#f0e9dd]">
                          {owned ? meta.nameMl : `${meta.shortMl} (കാണാനില്ല)`}
                        </div>
                        <p className="text-xs text-[#9ea8b8] mt-0.5 leading-snug">
                          {owned ? meta.descriptionMl : `സ്ഥലം: ${meta.locationHintMl}`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: JOURNAL (Collected Readable Notes & Landmark Discovery Log) */}
        {activeTab === 'journal' && (
          <div data-testid="journal-panel" className="mt-5">
            {orderedEntries.length === 0 ? (
              <div className="p-6 text-center bg-[#090c11] border border-white/10 text-sm text-[#9ca7b8]">
                ഇതുവരെ ജേണൽ കുറിപ്പുകളൊന്നും രേഖപ്പെടുത്തിയിട്ടില്ല. റോഡിലൂടെ മുന്നോട്ട് നീങ്ങി പ്രധാന സ്ഥലങ്ങളും കുറിപ്പുകളും കണ്ടെത്തൂ.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Entry List */}
                <div className="md:col-span-5 flex flex-col gap-2 max-h-[44dvh] md:max-h-[52dvh] overflow-y-auto pr-0.5">
                  {orderedEntries.map((id) => {
                    const entry = JOURNAL_CATALOG[id];
                    const isSelected = activeJournalEntry?.id === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`journal-entry-${id}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setSelectedJournalId(id);
                        }}
                        className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#17140e] border-amber-400/70 text-[#f5efe2]'
                            : 'bg-[#090c11] border-white/10 text-[#b7c0ce] hover:border-amber-400/35 hover:text-[#ebe5d9]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider mb-1">
                          <span
                            className={
                              entry.kind === 'note'
                                ? 'text-amber-300 font-semibold'
                                : 'text-[#8fb8d6]'
                            }
                          >
                            {entry.kind === 'note' ? 'ശേഖരിച്ച കുറിപ്പ്' : 'സ്ഥല വിവരണം'}
                          </span>
                          <span className="font-mono-num text-[#8793a6]">
                            {entry.meterLabel}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-semibold leading-snug">
                          {entry.title}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Full Readable Note / Landmark Entry Viewer */}
                <div className="md:col-span-7 p-5 bg-[#13110d] border border-amber-500/30 flex flex-col justify-between min-h-[240px]">
                  {activeJournalEntry && (
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-amber-300/85 mb-2">
                        <span>{activeJournalEntry.subtitle}</span>
                        <span className="font-mono-num text-[#9e9483]">
                          {activeJournalEntry.dateLabel}
                        </span>
                      </div>

                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[#f4ede0] mb-3.5 leading-snug">
                        {activeJournalEntry.title}
                      </h3>

                      <p className="text-sm sm:text-[15px] leading-relaxed text-[#d9d1c2]">
                        {activeJournalEntry.body}
                      </p>
                    </div>
                  )}

                  <div className="mt-6 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-[#8d96a6]">
                    <span>
                      {activeJournalEntry?.kind === 'note'
                        ? 'ശേഖരിച്ച തെളിവ് · സുമതി വളവ്'
                        : 'പ്രധാന സ്ഥല സന്ദർശന കുറിപ്പ്'}
                    </span>
                    <span className="font-mono-num">
                      {hud.journalEntries.length} / {ALL_JOURNAL_COUNT}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
