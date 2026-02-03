declare module "d3-flame-graph" {
  import { Selection } from "d3";

  interface FlameGraphData {
    name: string;
    value: number;
    children?: FlameGraphData[];
    self?: number;
    delta?: number;
    deltaPercent?: number;
  }

  interface FlameGraphChart {
    (selection: Selection<HTMLElement, FlameGraphData, null, undefined>): void;

    width(): number;

    width(value: number): FlameGraphChart;

    cellHeight(): number;

    cellHeight(value: number): FlameGraphChart;

    transitionDuration(): number;

    transitionDuration(value: number): FlameGraphChart;

    minFrameSize(): number;

    minFrameSize(value: number): FlameGraphChart;

    transitionEase(): (t: number) => number;

    transitionEase(value: (t: number) => number): FlameGraphChart;

    inverted(): boolean;

    inverted(value: boolean): FlameGraphChart;

    sort(): boolean;

    sort(value: boolean): FlameGraphChart;

    title(): string;

    title(value: string): FlameGraphChart;

    selfValue(): boolean;

    selfValue(value: boolean): FlameGraphChart;

    setColorMapper(
      mapper: (d: unknown, originalColor?: string) => string,
    ): FlameGraphChart;

    onClick(
      callback: (d: {
        data?: FlameGraphData;
        name?: string;
        value?: number;
      }) => void,
    ): FlameGraphChart;

    search(term: string | RegExp): number;

    clear(): void;

    resetZoom(): void;
  }

  export function flamegraph(): FlameGraphChart;
}
