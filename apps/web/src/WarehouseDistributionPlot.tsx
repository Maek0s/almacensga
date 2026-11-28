import { useEffect, useMemo, useRef } from "react";
import { init, use, type ComposeOption } from "echarts/core";
import { PieChart, type PieSeriesOption } from "echarts/charts";
import { TooltipComponent, type TooltipComponentOption } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

use([PieChart, TooltipComponent, SVGRenderer]);

type Slice = { label: string; value: number; color: string };
type PlotOption = ComposeOption<PieSeriesOption | TooltipComponentOption>;

function makeDistributionPlot(slices: Slice[], stock: boolean): PlotOption {
  const shape: Pick<PieSeriesOption, "radius" | "center" | "startAngle" | "endAngle"> = stock
    ? { radius: ["105%", "154%"], center: ["50%", "88%"], startAngle: 180, endAngle: 0 }
    : { radius: "83%" };

  return {
    tooltip: { trigger: "item", renderMode: "richText", formatter: "{b}: {c}" },
    series: [{
      type: "pie",
      ...shape,
      animationType: "expansion",
      label: { show: false },
      labelLine: { show: false },
      itemStyle: {
        borderColor: "#f8fafc",
        borderWidth: 2,
        borderRadius: 5,
        shadowBlur: 8,
        shadowColor: "#0f172a18",
        shadowOffsetY: 3,
      },
      emphasis: { focus: "self", scaleSize: 5, label: { show: false } },
      blur: { itemStyle: { opacity: 0.45 } },
      data: slices.map(({ label, value, color }) => ({ name: label, value, itemStyle: { color } })),
    }],
  };
}

export function WarehouseDistributionPlot({ slices, stock, onSelect }: { slices: Slice[]; stock: boolean; onSelect?: (status: string) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const option = useMemo(() => makeDistributionPlot(slices, stock), [slices, stock]);

  useEffect(() => {
    if (!element.current) return;
    const host = element.current;
    const chart = init(host, undefined, { renderer: "svg" });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chart.setOption({ ...option, animation: !reduceMotion, animationDuration: 650, animationEasing: "cubicOut" });
    if (onSelect) {
      chart.on("click", "series.pie", ({ dataIndex }) => {
        const slice = slices[dataIndex];
        if (slice) onSelect(slice.label);
      });
    }
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(host);
    return () => {
      resize.disconnect();
      chart.dispose();
    };
  }, [option, onSelect, slices]);

  return (
    <div className={`relative mx-auto w-full ${stock ? "aspect-[2/1] max-w-72" : "aspect-square max-w-52"}`}>
      <div ref={element} className="absolute inset-0" aria-hidden="true" />
    </div>
  );
}
