import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface GenerationProgress {
  current: number;
  target: number;
  currentBatch: number;
  totalBatches: number;
}

interface GenerationState {
  isGenerating: boolean;
  progress: GenerationProgress;
  sessionId: string | null;
  startTime: number | null;
  lastHeartbeat: number | null;
  topic: string | null;
  enableAgentMode: boolean;

  startGeneration: (sessionId: string, target: number, topic: string, enableAgentMode: boolean) => void;
  updateProgress: (current: number, batch: number) => void;
  updateHeartbeat: () => void;
  completeGeneration: () => void;
  cancelGeneration: () => void;
}

const resetProgress: GenerationProgress = { current: 0, target: 0, currentBatch: 0, totalBatches: 0 };

const resetState = {
  isGenerating: false,
  sessionId: null,
  startTime: null,
  lastHeartbeat: null,
  progress: resetProgress,
};

export const useGenerationStore = create<GenerationState>()(
  persist(
    (set) => ({
      isGenerating: false,
      progress: resetProgress,
      sessionId: null,
      startTime: null,
      lastHeartbeat: null,
      topic: null,
      enableAgentMode: false,

      startGeneration: (sessionId, target, topic, enableAgentMode) =>
        set({
          isGenerating: true,
          sessionId,
          startTime: Date.now(),
          lastHeartbeat: Date.now(),
          topic,
          enableAgentMode,
          progress: { current: 0, target, currentBatch: 0, totalBatches: Math.ceil(target / 20) },
        }),

      updateProgress: (current, batch) =>
        set((state) => ({
          progress: { ...state.progress, current, currentBatch: batch },
        })),

      updateHeartbeat: () => set({ lastHeartbeat: Date.now() }),

      completeGeneration: () => set(resetState),
      cancelGeneration: () => set(resetState),
    }),
    {
      name: 'generation-storage',
      partialize: (state) => ({
        isGenerating: state.isGenerating,
        progress: state.progress,
        sessionId: state.sessionId,
        startTime: state.startTime,
        lastHeartbeat: state.lastHeartbeat,
        topic: state.topic,
        enableAgentMode: state.enableAgentMode,
      }),
    }
  )
);
