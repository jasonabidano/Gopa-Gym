const express = require('express')
const Joi = require('joi')
const bcrypt = require('bcryptjs')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { toDateOnly } = require('../utils/date')
const { withLatestMembership, formatMember } = require('../services/member')
const { withDetails, formatMembership } = require('../services/membership')

const router = express.Router()

const passwordSchema = Joi.object({
  currentPassword: Joi.string().required().label('Password saat ini'),
  newPassword: Joi.string().min(8).required().label('Password baru'),
})

// Member dicari dari token, bukan dari URL, jadi gak bisa buka data member lain
router.get('/', async (req, res) => {
  const member = await prisma.member.findUnique({
    where: { userId: req.user.id },
    include: withLatestMembership,
  })
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  // Token lama masih berlaku sampai sehari, jadi member yang dinonaktifin langsung disuruh login ulang
  if (member.deletedAt) {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }

  // Periode yang dibatalkan udah gak berlaku, jadi gak usah ditampilin ke member
  const memberships = await prisma.membership.findMany({
    where: { memberId: member.id, voidedAt: null },
    orderBy: { startDate: 'desc' },
    include: withDetails,
  })

  const checkin = await prisma.checkin.findFirst({
    where: { memberId: member.id },
    orderBy: { checkedInAt: 'desc' },
  })
  let lastCheckin = null
  if (checkin) {
    lastCheckin = { checkinDate: toDateOnly(checkin.checkinDate), checkedInAt: checkin.checkedInAt }
  }

  res.json({
    status: 'success',
    data: {
      member: formatMember(member),
      memberships: memberships.map(formatMembership),
      lastCheckin,
    },
  })
})

// Password lama ditanya lagi biar HP yang ketinggalan masih login gak bisa dipakai ganti password
router.put('/password', validateBody(passwordSchema), async (req, res) => {
  const { currentPassword, newPassword } = req.body
  const member = await prisma.member.findUnique({
    where: { userId: req.user.id },
    include: { user: true },
  })
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  if (member.deletedAt) {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }

  const isPasswordMatch = await bcrypt.compare(currentPassword, member.user.passwordHash)
  // 400 bukan 401, soalnya frontend langsung logout tiap dapet 401
  if (!isPasswordMatch) {
    throw new ClientError('Password saat ini salah')
  }

  const passwordHash = await bcrypt.hash(newPassword, 10)
  await prisma.user.update({ where: { id: member.userId }, data: { passwordHash } })
  res.json({ status: 'success', message: 'Password berhasil diubah' })
})

module.exports = router
