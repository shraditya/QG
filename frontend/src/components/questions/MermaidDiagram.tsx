import { useEffect, useRef, useState } from 'react';

interface MermaidDiagramProps {
  chart: string;
  className?: string;
}

let mermaidLoaded = false;

async function getMermaid() {
  if (!mermaidLoaded) {
    const m = await import('mermaid');
    m.default.initialize({
      startOnLoad: false,
      theme: 'default',
      securityLevel: 'loose',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    });
    mermaidLoaded = true;
    return m.default;
  }
  const m = await import('mermaid');
  return m.default;
}

const MermaidDiagram = ({ chart, className = '' }: MermaidDiagramProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    if (!chart) return;

    let cancelled = false;
    const renderId = `mermaid-${Math.random().toString(36).slice(2, 9)}`;

    getMermaid().then((mermaid) => {
      if (cancelled) return;
      return mermaid.render(renderId, chart).then((result) => {
        if (cancelled) return;
        setSvg(result.svg);
        if (ref.current && result.bindFunctions) {
          result.bindFunctions(ref.current);
        }
      });
    }).catch((err) => {
      if (cancelled) return;
      setSvg(`<pre class="text-red-500 text-xs">Mermaid render error: ${err.message}</pre>`);
    });

    return () => { cancelled = true; };
  }, [chart]);

  if (!svg) return null;

  return (
    <div
      className={`bg-slate-50 p-4 rounded-lg border border-slate-200 overflow-x-auto ${className}`}
      ref={ref}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

export default MermaidDiagram;
