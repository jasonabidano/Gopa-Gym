const { todayWita, toDateOnly } = require('../utils/date')

// Dipakai /members buat admin dan /me buat member, biar bentuk data membernya sama
const withLatestMembership = {
  memberships: {
    where: { voidedAt: null },
    orderBy: { endDate: 'desc' },
    take: 1,
    select: { endDate: true },
  },
}

// Status dihitung dari periode paling akhir, jadi gak perlu disimpan
const formatMember = (m) => {
  const latest = m.memberships[0]
  let membershipStatus = 'none'
  if (latest) {
    membershipStatus = latest.endDate >= todayWita() ? 'active' : 'expired'
  }

  return {
    id: m.id,
    memberCode: m.memberCode,
    qrToken: m.qrToken,
    fullName: m.fullName,
    phone: m.phone,
    address: m.address,
    gender: m.gender,
    birthDate: m.birthDate ? toDateOnly(m.birthDate) : null,
    photoUrl: m.photoUrl,
    joinedAt: toDateOnly(m.joinedAt),
    isActive: !m.deletedAt,
    hasAccount: m.userId !== null,
    membershipStatus,
    membershipEndDate: latest ? toDateOnly(latest.endDate) : null,
    createdAt: m.createdAt,
  }
}

module.exports = { withLatestMembership, formatMember }
