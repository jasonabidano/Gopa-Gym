const prisma = require('../db')
const { todayWita, daysBetween, toDateOnly } = require('../utils/date')

const withDetails = {
  package: { select: { id: true, name: true, durationDays: true } },
  payment: { select: { id: true, amount: true, method: true, paidAt: true, note: true } },
}

const formatMembership = (m) => ({
  id: m.id,
  memberId: m.memberId,
  type: m.type,
  startDate: toDateOnly(m.startDate),
  endDate: toDateOnly(m.endDate),
  price: m.price,
  package: m.package,
  payment: m.payment,
  createdAt: m.createdAt,
  voidedAt: m.voidedAt,
  voidedBy: m.voidedBy,
  voidReason: m.voidReason,
})

// Dipakai juga sama check-in, jadi aturan aktif/habis cukup ada di sini
const getMembershipStatus = async (memberId) => {
  const today = todayWita()
  const memberships = await prisma.membership.findMany({
    where: { memberId, voidedAt: null },
    orderBy: { endDate: 'desc' },
    include: withDetails,
  })

  if (memberships.length === 0) {
    return { status: 'none', daysLeft: 0, membership: null }
  }

  const current = memberships.find((m) => m.startDate <= today && m.endDate >= today)
  if (!current) {
    return { status: 'expired', daysLeft: 0, membership: formatMembership(memberships[0]) }
  }

  // Kalau udah perpanjang duluan, sisa hari dihitung sampai periode paling akhir
  return {
    status: 'active',
    daysLeft: daysBetween(today, memberships[0].endDate),
    membership: formatMembership(current),
  }
}

module.exports = { withDetails, formatMembership, getMembershipStatus }
