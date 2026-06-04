import { create } from 'zustand';

interface UiStore {
  liveScores: Record<
    string,
    { automation_score: number; coordination_score: number; updated_at: string }
  >;
  upsertLiveScore: (
    pseudonym: string,
    data: { automation_score: number; coordination_score: number; updated_at: string }
  ) => void;
}

export const useUiStore = create<UiStore>((set) => ({
  liveScores: {},
  upsertLiveScore: (pseudonym, data) =>
    set((s) => ({ liveScores: { ...s.liveScores, [pseudonym]: data } })),
}));
