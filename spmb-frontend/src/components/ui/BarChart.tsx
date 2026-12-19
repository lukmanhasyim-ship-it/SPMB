interface BarChartDatum {
  label: string
  value: number
  color?: string
}

interface BarChartProps {
  data: BarChartDatum[]
  height?: number
  className?: string
  valueSuffix?: string
}

export default function BarChart({
  data,
  height = 180,
  className = '',
  valueSuffix = 'siswa',
}: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value || 0), 0)

  if (data.length === 0) {
    return <p className="text-sm text-slate-400 text-center py-10">Belum ada data</p>
  }

  return (
    <div className={className}>
      <div className="overflow-x-auto">
        <div className="flex items-end gap-4 sm:gap-6 px-1" style={{ minWidth: Math.max(data.length * 72, 180) }}>
          {data.map((d) => {
            const value = d.value || 0
            const barHeight = max > 0 ? Math.round((value / max) * height) : 0
            // Keep a small visible stub for zero so the column still reads as a bar slot.
            const displayHeight = value > 0 ? Math.max(barHeight, 6) : 2

            return (
              <div key={d.label} className="flex-1 min-w-[56px] flex flex-col items-center">
                <span className="text-xs font-semibold text-slate-700 tabular-nums mb-2">
                  {value} <span className="font-medium text-slate-400">{valueSuffix}</span>
                </span>
                <div className="w-full flex items-end justify-center" style={{ height }}>
                  <div
                    className="w-full max-w-[56px] rounded-t-lg transition-all duration-500"
                    style={{
                      height: displayHeight,
                      backgroundColor: d.color || '#2f7d4f',
                      opacity: value === 0 ? 0.25 : 0.9,
                    }}
                    title={`${d.label}: ${value} ${valueSuffix}`}
                    aria-label={`${d.label}: ${value} ${valueSuffix}`}
                    role="img"
                  />
                </div>
                <div className="w-full mt-3 border-t border-slate-200 pt-2">
                  <p className="text-[11px] sm:text-xs text-slate-500 text-center leading-snug break-words">
                    {d.label}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
