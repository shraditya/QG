import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useGenerationStore } from '@/stores/generationStore';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Loader2, X, Bot } from 'lucide-react';
import { toast } from 'sonner';

export function GenerationStatusBanner() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isGenerating, progress, topic, enableAgentMode, startTime, cancelGeneration } = useGenerationStore();

  // Calculate elapsed time
  const getElapsedTime = () => {
    if (!startTime) return '0s';
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
  };

  // Auto-update elapsed time
  useEffect(() => {
    if (!isGenerating) return;

    const interval = setInterval(() => {
      // Force re-render to update elapsed time
      // This is a hack, but works for simple use case
    }, 1000);

    return () => clearInterval(interval);
  }, [isGenerating]);

  // Don't show banner on Generate page (has its own purple button)
  if (!isGenerating || location.pathname === '/generate') return null;

  const progressPercent = (progress.current / progress.target) * 100;

  return (
    <div className="fixed top-0 left-0 right-0 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg z-50">
      <div className="container mx-auto px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <Loader2 className="h-5 w-5 animate-spin" />
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold">
                  Generating questions{topic ? ` for "${topic}"` : ''}...
                </span>
                {enableAgentMode && (
                  <span className="flex items-center gap-1 text-xs bg-purple-500/30 px-2 py-0.5 rounded">
                    <Bot className="h-3 w-3" />
                    Agent Mode
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm">
                <span>
                  {progress.current}/{progress.target} questions
                </span>
                <span>
                  Batch {progress.currentBatch}/{progress.totalBatches}
                </span>
                <span className="text-blue-200">⏱️ {getElapsedTime()}</span>
              </div>
              <Progress
                value={progressPercent}
                className="h-1.5 mt-2 bg-blue-400/30"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/generate')}
              className="bg-white/20 hover:bg-white/30 text-white border-0"
            >
              View Progress
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (confirm('Are you sure you want to cancel the generation?')) {
                  cancelGeneration();
                  toast.info('Generation cancelled');
                }
              }}
              className="hover:bg-white/20 text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
