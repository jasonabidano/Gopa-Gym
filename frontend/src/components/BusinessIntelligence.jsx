import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { Card, Stat } from './ui'

const formatRupiah = (val) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(val) || 0)

const formatPrediksiRupiah = (val, step = 1000) => {
  const rounded = Math.round((Number(val) || 0) / step) * step
  return formatRupiah(rounded)
}

export default function BusinessIntelligence() {
  const [data, setData] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.analytics
      .bi()
      .then((res) => {
        if (!active) return
        const payload = res?.data?.payload ?? res?.payload ?? res?.data ?? res ?? {}
        const updated = res?.data?.updatedAt ?? res?.updatedAt ?? null
        setData(payload)
        setUpdatedAt(updated)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Gagal memuat data Business Intelligence')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return (
      <Card className="p-6 text-sm opacity-70">
        Memuat data Business Intelligence &amp; ML Forecast...
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="p-6 text-sm text-red-500">
        Terjadi kesalahan: {error}
      </Card>
    )
  }

  const forecast = data?.ml_forecast ?? {}
  const dailyForecast = Array.isArray(forecast?.daily_forecast)
    ? forecast.daily_forecast
    : []
  const totalPredicted = dailyForecast.reduce(
    (sum, item) => sum + (Number(item?.predicted_revenue) || 0),
    0
  )
  const kpiSummary = data?.business_intelligence?.kpi_summary ?? {}
  const realtimeRevenue = Number(kpiSummary?.total_revenue_all_time ?? 0)

  const topProducts = Array.isArray(data?.business_intelligence?.top_products_restock)
    ? data.business_intelligence.top_products_restock
    : []
  const bestSeller = topProducts.find((p) => Number(p?.total_qty) > 0) ?? topProducts[0]
  const bestSellerLabel = bestSeller
    ? `${bestSeller.name} (${bestSeller.total_qty ?? 0} ${bestSeller.unit || 'pcs'})`
    : 'Belum ada penjualan'

  const goldenHour = data?.business_intelligence?.golden_hour ?? {}
  const rawPeakHours = goldenHour?.by_hour ?? []
  const rawPeakDays = goldenHour?.by_day ?? []

  const getCount = (item) => Number(item?.total_traffic ?? item?.count ?? item?.total ?? 0)

  const peakHours = Array.isArray(rawPeakHours)
    ? rawPeakHours.map((item) => ({
        hour: item?.hour_wita ?? item?.hour ?? item?.jam ?? '-',
        count: getCount(item),
      }))
    : []

  const peakDays = Array.isArray(rawPeakDays)
    ? rawPeakDays.map((item) => ({
        day: item?.day ?? item?.hari ?? '-',
        count: getCount(item),
      }))
    : []

  const maxHourCount = Math.max(...peakHours.map((p) => p.count), 1)
  const maxDayCount = Math.max(...peakDays.map((p) => p.count), 1)

  return (
    <div className="mb-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Business Intelligence &amp; ML Forecast</h2>
          <p className="text-sm opacity-60">
            Sumber data: {data?.source || 'Supabase PostgreSQL (Live)'}
          </p>
        </div>
        {updatedAt && (
          <span className="text-xs opacity-50">
            Terakhir diperbarui: {new Date(updatedAt).toLocaleString('id-ID')}
          </span>
        )}
      </div>

      {/* Menggunakan komponen Stat bawaan agar 100% seragam dengan kartu di Analytics.jsx */}
      {/* Grid 2x2: Analisis Revenue, Produk Terlaris, Target Bulan, & Total Proyeksi */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat
          label="Analisis Revenue (Real Time)"
          value={formatRupiah(realtimeRevenue)}
        />
        <Stat
          label="Produk Terlaris"
          value={bestSellerLabel}
        />
        <Stat
          label="Target Bulan Prediksi"
          value={forecast?.target_month || '-'}
        />
        <Stat
            label="Total Proyeksi Revenue"
            value={formatPrediksiRupiah(totalPredicted)}
        />
      </div>

      {/* Grafik Batang Jam Sibuk (Per Jam & Per Hari) */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider opacity-60">
            Jam Sibuk Operasional
          </h3>
          <p className="mt-1 text-xs opacity-50">
            Puncak kunjungan berdasarkan jam dan hari (WITA)
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Per Jam (by_hour) */}
          <div>
            <h4 className="mb-3 text-xs font-medium opacity-70">Berdasarkan Jam</h4>
            {peakHours.length === 0 ? (
              <p className="text-sm opacity-60">Belum ada data jam sibuk.</p>
            ) : (
              <div className="space-y-3">
                {peakHours.map((item) => {
                  const widthPercent = Math.round((item.count / maxHourCount) * 100)
                  return (
                    <div key={String(item.hour)} className="flex items-center gap-3 text-sm">
                      <span className="w-16 shrink-0 text-right font-mono text-xs opacity-60">
                        {item.hour}
                      </span>
                      <div className="h-5 flex-1 overflow-hidden rounded-full border border-line bg-bg">
                        <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                                width: `${widthPercent}%`,
                                backgroundColor: '#a3e635',
                                minWidth: item.count > 0 ? '8px' : '0px',
                            }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-xs font-medium">
                        {item.count}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Per Hari (by_day) */}
          <div>
            <h4 className="mb-3 text-xs font-medium opacity-70">Berdasarkan Hari</h4>
            {peakDays.length === 0 ? (
              <p className="text-sm opacity-60">Belum ada data harian.</p>
            ) : (
              <div className="space-y-3">
                {peakDays.map((item) => {
                  const widthPercent = Math.round((item.count / maxDayCount) * 100)
                  return (
                    <div key={String(item.day)} className="flex items-center gap-3 text-sm">
                      <span className="w-20 shrink-0 text-right text-xs opacity-60">
                        {item.day}
                      </span>
                      <div className="h-5 flex-1 overflow-hidden rounded-full border border-line bg-bg">
                        <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                                width: `${widthPercent}%`,
                                backgroundColor: '#a3e635',
                                minWidth: item.count > 0 ? '8px' : '0px',
                            }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-xs font-medium">
                        {item.count}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Tabel Prediksi Harian menggunakan Card bawaan */}
      {dailyForecast.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase opacity-60">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Prediksi Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {dailyForecast.slice(0, 14).map((row) => (
                  <tr key={row.date}>
                    <td className="px-4 py-2.5">{row.date}</td>
                    <td className="px-4 py-2.5 font-medium text-lime-400">
                        {formatPrediksiRupiah(row.predicted_revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}