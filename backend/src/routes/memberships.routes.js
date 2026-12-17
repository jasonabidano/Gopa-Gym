const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { todayWita, addDays, toDateOnly } = require('../utils/date')
const { withDetails, formatMembership, getMembershipStatus } = require('../services/membership')

const router = express.Router()

const membershipSchema = Joi.object({
  memberId: Joi.string().uuid().required().label('Member'),
  packageId: Joi.string().uuid().required().label('Paket'),
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).label('Tanggal mulai'),
  payment: Joi.object({
    method: Joi.string().valid('cash', 'transfer', 'qris').required().label('Metode bayar'),
    amount: Joi.number().integer().min(1).label('Nominal bayar'),
    note: Joi.string().trim().max(500).allow('', null).label('Catatan'),
  }).required().label('Pembayaran'),
})

const voidSchema = Joi.object({
  reason: Joi.string().trim().max(500).required().label('Alasan'),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

// Member nonaktif tetap dicari, riwayatnya masih dipakai halaman admin
const findMemberOrThrow = async (id) => {
  const member = isUuid(id) ? await prisma.member.findUnique({ where: { id } }) : null
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  return member
}

// Buat aktivasi, boleh tanggal lalu (data lama dari buku) tapi gak boleh lewat hari ini
const parseStartDate = (value, today) => {
  if (!value) {
    return today
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime()) || toDateOnly(date) !== value) {
    throw new ClientError('Tanggal mulai tidak valid')
  }
  if (date > today) {
    throw new ClientError('Tanggal mulai tidak boleh setelah hari ini')
  }
  return date
}

router.post('/memberships', validateBody(membershipSchema), async (req, res) => {
  const { memberId, packageId, payment } = req.body
  const staffId = req.user.id
  const today = todayWita()
  const requestedStart = parseStartDate(req.body.startDate, today)

  const member = await findMemberOrThrow(memberId)
  if (member.deletedAt) {
    throw new ClientError('Member sudah dinonaktifkan')
  }

  const pkg = await prisma.package.findUnique({ where: { id: packageId } })
  if (!pkg) {
    throw new NotFoundError('Paket tidak ditemukan')
  }
  if (!pkg.isActive) {
    throw new ClientError('Paket sudah tidak dijual')
  }

  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'admin', isActive: true },
  })
  if (!staff) {
    throw new ClientError('Staf tidak ditemukan')
  }

  // Masih aktif berarti perpanjangan, mulai sehari setelah habis biar sisa harinya gak hangus
  const latest = await prisma.membership.findFirst({
    where: { memberId, voidedAt: null },
    orderBy: { endDate: 'desc' },
  })
  const isRenewal = latest && latest.endDate >= today
  const startDate = isRenewal ? addDays(latest.endDate, 1) : requestedStart

  // Data lama dari buku: tanggal bayarnya dikira dari tanggal mulai, dan gak ikut rekap
  const isBackfill = startDate < today

  // Payment dibuat sekalian biar selalu kesimpan bareng membership-nya
  const membership = await prisma.membership.create({
    data: {
      memberId,
      packageId,
      type: isRenewal ? 'renewal' : 'activation',
      startDate,
      endDate: addDays(startDate, pkg.durationDays - 1),
      price: pkg.price,
      createdBy: staffId,
      payment: {
        create: {
          amount: payment.amount ?? pkg.price,
          method: payment.method,
          note: payment.note || null,
          receivedBy: staffId,
          isBackfill,
          paidAt: isBackfill ? startDate : new Date(),
        },
      },
    },
    include: withDetails,
  })

  res.status(201).json({
    status: 'success',
    message: membership.type === 'renewal' ? 'Membership berhasil diperpanjang' : 'Membership berhasil diaktifkan',
    data: { membership: formatMembership(membership) },
  })
})

router.post('/memberships/:id/void', validateBody(voidSchema), async (req, res) => {
  const { id } = req.params
  const { reason } = req.body
  const staffId = req.user.id

  const membership = isUuid(id) ? await prisma.membership.findUnique({ where: { id } }) : null
  if (!membership) {
    throw new NotFoundError('Membership tidak ditemukan')
  }
  if (membership.voidedAt) {
    throw new ClientError('Membership sudah dibatalkan')
  }

  // Cuma periode terakhir, karena tanggal mulai perpanjangan dihitung dari periode sebelumnya
  const latest = await prisma.membership.findFirst({
    where: { memberId: membership.memberId, voidedAt: null },
    orderBy: { endDate: 'desc' },
  })
  if (latest.id !== membership.id) {
    throw new ClientError('Hanya periode terakhir yang bisa dibatalkan')
  }

  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'admin', isActive: true },
  })
  if (!staff) {
    throw new ClientError('Staf tidak ditemukan')
  }

  // Pembayarannya gak diubah, ikut batal lewat periodenya
  const voidedMembership = await prisma.membership.update({
    where: { id },
    data: { voidedAt: new Date(), voidedBy: staffId, voidReason: reason },
    include: withDetails,
  })

  res.json({
    status: 'success',
    message: 'Membership berhasil dibatalkan',
    data: { membership: formatMembership(voidedMembership) },
  })
})

router.get('/members/:id/memberships', async (req, res) => {
  const member = await findMemberOrThrow(req.params.id)
  const memberships = await prisma.membership.findMany({
    where: { memberId: member.id },
    orderBy: { startDate: 'desc' },
    include: withDetails,
  })
  res.json({ status: 'success', data: { memberships: memberships.map(formatMembership) } })
})

router.get('/members/:id/membership-status', async (req, res) => {
  const member = await findMemberOrThrow(req.params.id)
  res.json({ status: 'success', data: await getMembershipStatus(member.id) })
})

module.exports = router
