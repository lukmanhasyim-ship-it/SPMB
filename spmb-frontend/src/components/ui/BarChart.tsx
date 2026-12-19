interface BarChartDatum {
  label: string
  value: number
  color?: string
}

interface BarChartProps {
  data: BarChartDatum[]
  className?: string
  valueSuffix?: string
}

export default function BarChart({
  data,
  className = '',
  valueSuffix = 'siswa',
}: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value || 0), 0)

  if (data.length === 0) {
    return <p className="text-sm text-slate-400 text-center py-10">Belum ada data</p>
  }

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {data.map((d) => {
        const value = d.value || 0
        const widthPercent = max > 0 ? (value / max) * 100 : 0
        // Keep a small visible stub for zero so the row still reads as a bar slot.
        const displayWidth = value > 0 ? Math.max(widthPercent, 2) : 0

        return (
          <div key={d.label} className="flex items-center gap-3">
            <div className="w-28 sm:w-36 shrink-0">
              <p className="text-sm font-medium text-slate-600 truncate" title={d.label}>
                {d.label}
              </p>
            </div>
            <div className="flex-1 min-w-0">
              <div className="h-7 w-full rounded-lg bg-slate-100/90 overflow-hidden">
                <div
                  className="h-full rounded-lg transition-all duration-500"
                  style={{
                    width: `${displayWidth}%`,
                    backgroundColor: d.color || '#2f7d4f',
                    opacity: value === 0 ? 0.25 : 0.9,
                  }}
                  title={`${d.label}: ${value} ${valueSuffix}`}
                  aria-label={`${d.label}: ${value} ${valueSuffix}`}
                  role="img"
                />
              </div>
            </div>
            <div className="w-20 sm:w-24 shrink-0 text-right">
              <span className="text-sm font-semibold text-slate-700 tabular-nums">{value}</span>{' '}
              <span className="text-xs text-slate-400">{valueSuffix}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
