const express = require('express')
const prisma = require('../db')
const { ClientError } = require('../errors')
const { todayWita, addDays, toDateOnly } = require('../utils/date')

const router = express.Router()

const formatVoided = (row) => {
  if (!row.voidedAt) {
    return null
  }
  return { at: row.voidedAt, by: row.voider, reason: row.voidReason }
}

router.get('/', async (req, res) => {
  const { date } = req.query
  const day = date ? new Date(date) : todayWita()
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()))) {
    throw new ClientError('Tanggal harus berformat YYYY-MM-DD')
  }

  // Waktu di database UTC, jadi harinya dihitung dari jam 00.00 WITA
  const start = new Date(`${toDateOnly(day)}T00:00:00+08:00`)
  const end = addDays(start, 1)

  const payments = await prisma.payment.findMany({
    where: { paidAt: { gte: start, lt: end } },
    include: {
      receiver: { select: { id: true, name: true } },
      membership: {
        include: {
          member: { select: { id: true, memberCode: true, fullName: true } },
          package: { select: { id: true, name: true } },
          voider: { select: { id: true, name: true } },
        },
      },
    },
  })

  const sales = await prisma.sale.findMany({
    where: { soldAt: { gte: start, lt: end } },
    include: {
      recorder: { select: { id: true, name: true } },
      voider: { select: { id: true, name: true } },
      items: { include: { product: { select: { name: true } } } },
    },
  })

  const transactions = []

  for (const payment of payments) {
    const membership = payment.membership
    transactions.push({
      type: 'membership',
      id: membership.id,
      time: payment.paidAt,
      amount: payment.amount,
      method: payment.method,
      note: payment.note,
      recordedBy: payment.receiver,
      voided: formatVoided(membership),
      // Biar CSV harian bisa nandain data lama dari buku yang gak dihitung rekap
      isBackfill: payment.isBackfill,
      membership: {
        type: membership.type,
        startDate: toDateOnly(membership.startDate),
        endDate: toDateOnly(membership.endDate),
        member: membership.member,
        package: membership.package,
      },
    })
  }

  for (const sale of sales) {
    transactions.push({
      type: 'sale',
      id: sale.id,
      time: sale.soldAt,
      amount: sale.total,
      method: sale.method,
      note: sale.note,
      recordedBy: sale.recorder,
      voided: formatVoided(sale),
      isBackfill: false,
      items: sale.items.map((item) => ({
        name: item.product.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      })),
    })
  }

  // Datanya dari dua tabel, jadi diurutin ulang biar yang terbaru paling atas
  transactions.sort((a, b) => b.time - a.time)

  res.json({ status: 'success', data: { date: toDateOnly(day), transactions } })
})

module.exports = router
