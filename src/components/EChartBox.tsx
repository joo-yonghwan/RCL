import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { ThemeMode } from '../types';

export interface ChartThemeColors {
  text: string;
  axis: string;
  grid: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  surface: string;
  splitAreaA: string;
  splitAreaB: string;
}

export function getChartTheme(theme: ThemeMode): ChartThemeColors {
  if (theme === 'dark') {
    return {
      text: '#f8fafc',
      axis: '#94a3b8',
      grid: '#1f2937',
      tooltipBg: 'rgba(15, 23, 42, 0.96)',
      tooltipBorder: '#334155',
      tooltipText: '#f8fafc',
      surface: '#111827',
      splitAreaA: 'rgba(255,255,255,0.02)',
      splitAreaB: 'rgba(255,255,255,0.045)',
    };
  }
  return {
    text: '#0f172a',
    axis: '#64748b',
    grid: '#e2e8f0',
    tooltipBg: 'rgba(255, 255, 255, 0.97)',
    tooltipBorder: '#cbd5e1',
    tooltipText: '#0f172a',
    surface: '#ffffff',
    splitAreaA: 'rgba(15,23,42,0.015)',
    splitAreaB: 'rgba(15,23,42,0.035)',
  };
}

interface EChartBoxProps {
  option: echarts.EChartsOption;
  height?: number;
  className?: string;
}

export function EChartBox({ option, height = 280, className = '' }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className={`w-full ${className}`}
    />
  );
}
