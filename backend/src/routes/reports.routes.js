const express = require('express')
const prisma = require('../db')
const { ClientError } = require('../errors')
const { todayWita, addDays, toDateOnly } = require('../utils/date')

const router = express.Router()

// Waktu di database UTC, jadi harinya dihitung dari jam 00.00 WITA
const witaStart = (date) => new Date(`${toDateOnly(date)}T00:00:00+08:00`)

const findPaymentsAndSales = async (start, end) => {
  const payments = await prisma.payment.findMany({
    // Data lama dari buku udah dibayar sebelum aplikasi dipakai
    where: { paidAt: { gte: start, lt: end }, isBackfill: false },
    include: {
      receiver: { select: { id: true, name: true } },
      membership: { select: { type: true, voidedAt: true } },
    },
    orderBy: { paidAt: 'asc' },
  })

  const sales = await prisma.sale.findMany({
    where: { soldAt: { gte: start, lt: end } },
    include: {
      recorder: { select: { id: true, name: true } },
      items: { include: { product: { select: { name: true, kind: true } } } },
    },
    orderBy: { soldAt: 'asc' },
  })

  return { payments, sales }
}

const addMoney = (summary, staff, method, amount) => {
  if (method === 'cash') {
    summary.cash += amount
  } else if (method === 'transfer') {
    summary.transfer += amount
  } else {
    summary.qris += amount
  }

  let staffRow = summary.byStaff.find((row) => row.id === staff.id)
  if (!staffRow) {
    staffRow = { id: staff.id, name: staff.name, cash: 0, total: 0 }
    summary.byStaff.push(staffRow)
  }
  staffRow.total += amount
  // Tunai dipisah biar tiap admin bisa nyocokin uang di laci
  if (method === 'cash') {
    staffRow.cash += amount
  }
}

const buildSummary = (payments, sales) => {
  const summary = {
    visitors: 0,
    visitTotal: 0,
    newMembers: 0,
    renewals: 0,
    membershipTotal: 0,
    productTotal: 0,
    cash: 0,
    transfer: 0,
    qris: 0,
    voidedCount: 0,
    voidedTotal: 0,
    total: 0,
    products: [],
    byStaff: [],
  }

  for (const payment of payments) {
    // Pembayaran gak punya kolom batal sendiri, ikut periodenya
    if (payment.membership.voidedAt) {
      summary.voidedCount += 1
      summary.voidedTotal += payment.amount
    } else {
      if (payment.membership.type === 'activation') {
        summary.newMembers += 1
      } else {
        summary.renewals += 1
      }
      summary.membershipTotal += payment.amount
      addMoney(summary, payment.receiver, payment.method, payment.amount)
    }
  }

  for (const sale of sales) {
    if (sale.voidedAt) {
      summary.voidedCount += 1
      summary.voidedTotal += sale.total
    } else {
      for (const item of sale.items) {
        if (item.product.kind === 'visit') {
          summary.visitors += item.quantity
          summary.visitTotal += item.subtotal
        } else {
          summary.productTotal += item.subtotal

          let productRow = summary.products.find((row) => row.name === item.product.name)
          if (!productRow) {
            productRow = { name: item.product.name, quantity: 0, total: 0 }
            summary.products.push(productRow)
          }
          productRow.quantity += item.quantity
          productRow.total += item.subtotal
        }
      }
      addMoney(summary, sale.recorder, sale.method, sale.total)
    }
  }

  summary.total = summary.visitTotal + summary.membershipTotal + summary.productTotal
  return summary
}

// Baris per hari atau per bulan cukup angkanya, daftar produk dan admin udah ada di summary
const buildRow = (payments, sales, start, end) => {
  const rowPayments = payments.filter((payment) => payment.paidAt >= start && payment.paidAt < end)
  const rowSales = sales.filter((sale) => sale.soldAt >= start && sale.soldAt < end)

  const row = buildSummary(rowPayments, rowSales)
  delete row.products
  delete row.byStaff
  return row
}

router.get('/daily', async (req, res) => {
  const { date } = req.query
  const day = date ? new Date(date) : todayWita()
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()))) {
    throw new ClientError('Tanggal harus berformat YYYY-MM-DD')
  }

  const start = witaStart(day)
  const end = addDays(start, 1)
  const { payments, sales } = await findPaymentsAndSales(start, end)
  const summary = buildSummary(payments, sales)

  res.json({ status: 'success', data: { date: toDateOnly(day), summary } })
})

router.get('/monthly', async (req, res) => {
  const today = todayWita()
  const month = req.query.month || toDateOnly(today).slice(0, 7)
  const monthStart = new Date(`${month}-01`)
  if (!/^\d{4}-\d{2}$/.test(month) || Number.isNaN(monthStart.getTime())) {
    throw new ClientError('Bulan harus berformat YYYY-MM')
  }
  const year = monthStart.getUTCFullYear()
  const monthIndex = monthStart.getUTCMonth()
  // Bulan 12 + 1 otomatis jadi Januari tahun depan
  const nextMonthStart = new Date(Date.UTC(year, monthIndex + 1, 1))

  const start = witaStart(monthStart)
  const end = witaStart(nextMonthStart)
  const { payments, sales } = await findPaymentsAndSales(start, end)
  const summary = buildSummary(payments, sales)

  // Bulan berjalan cuma sampai hari ini, hari yang belum lewat gak dikasih baris
  const monthEnd = addDays(nextMonthStart, -1)
  const lastDay = monthEnd < today ? monthEnd : today

  const days = []
  for (let day = monthStart; day <= lastDay; day = addDays(day, 1)) {
    const dayStart = witaStart(day)
    const dayEnd = addDays(dayStart, 1)
    const row = buildRow(payments, sales, dayStart, dayEnd)
    days.push({ date: toDateOnly(day), ...row })
  }

  res.json({ status: 'success', data: { month, summary, days } })
})

router.get('/yearly', async (req, res) => {
  const today = todayWita()
  const year = req.query.year || toDateOnly(today).slice(0, 4)
  if (!/^\d{4}$/.test(year)) {
    throw new ClientError('Tahun harus berformat YYYY')
  }
  const yearNumber = Number(year)
  const yearStart = new Date(Date.UTC(yearNumber, 0, 1))
  const nextYearStart = new Date(Date.UTC(yearNumber + 1, 0, 1))

  const start = witaStart(yearStart)
  const end = witaStart(nextYearStart)
  const { payments, sales } = await findPaymentsAndSales(start, end)
  const summary = buildSummary(payments, sales)

  const months = []
  for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
    const monthStart = new Date(Date.UTC(yearNumber, monthIndex, 1))
    const nextMonthStart = new Date(Date.UTC(yearNumber, monthIndex + 1, 1))

    // Tahun berjalan cuma sampai bulan ini, bulan yang belum dateng gak dikasih baris
    if (monthStart <= today) {
      const row = buildRow(payments, sales, witaStart(monthStart), witaStart(nextMonthStart))
      months.push({ month: toDateOnly(monthStart).slice(0, 7), ...row })
    }
  }

  res.json({ status: 'success', data: { year, summary, months } })
})

module.exports = router
