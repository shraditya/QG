import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Clear stale batch-generation state before Zustand reads localStorage.
// If the heartbeat is older than 15s, no tab is actively generating.
try {
  const raw = localStorage.getItem('generation-storage');
  if (raw) {
    const stored = JSON.parse(raw);
    const state = stored?.state;
    if (state?.isGenerating) {
      const isStale = !state.lastHeartbeat || (Date.now() - state.lastHeartbeat) > 15000;
      if (isStale) {
        stored.state = {
          ...state,
          isGenerating: false,
          sessionId: null,
          startTime: null,
          lastHeartbeat: null,
          progress: { current: 0, target: 0, currentBatch: 0, totalBatches: 0 },
        };
        localStorage.setItem('generation-storage', JSON.stringify(stored));
      }
    }
  }
} catch (_) { /* ignore parse errors */ }

createRoot(document.getElementById("root")!).render(<App />);
