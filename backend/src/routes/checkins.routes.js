const crypto = require('crypto')
const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { todayWita, toDateOnly } = require('../utils/date')
const { getMembershipStatus } = require('../services/membership')

const router = express.Router()

// Scan kirim qrValue, cari manual kirim memberId, cukup salah satu
const lookupSchema = Joi.object({
  qrValue: Joi.string().trim().max(200).label('QR'),
  memberId: Joi.string().uuid().label('Member'),
}).xor('qrValue', 'memberId').messages({
  'object.missing': 'QR atau member wajib diisi',
  'object.xor': 'Isi QR atau member saja, jangan keduanya',
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

const withNames = {
  member: { select: { id: true, memberCode: true, fullName: true } },
  processor: { select: { id: true, name: true } },
}

const formatCheckin = (c) => ({
  id: c.id,
  checkinDate: toDateOnly(c.checkinDate),
  checkedInAt: c.checkedInAt,
  method: c.method,
  member: c.member,
  checkedInBy: c.processor,
})

// QR wajib KODE|TOKEN, kode doang ditolak biar QR gak bisa dibikin cuma dari kode member
const findMember = async ({ qrValue, memberId }) => {
  let member = null
  if (qrValue) {
    const [code, token] = qrValue.toUpperCase().split('|')
    if (!token) {
      throw new ClientError('QR tidak valid')
    }
    member = await prisma.member.findUnique({ where: { memberCode: code } })
    if (!member) {
      throw new ClientError('QR tidak dikenal')
    }
    if (token !== member.qrToken) {
      throw new ClientError('QR sudah tidak berlaku, minta member menampilkan QR terbaru')
    }
  } else {
    member = await prisma.member.findUnique({ where: { id: memberId } })
    if (!member) {
      throw new NotFoundError('Member tidak ditemukan')
    }
  }

  if (member.deletedAt) {
    throw new ClientError('Member sudah dinonaktifkan')
  }
  return member
}

// Formatnya disamain sama default di database: 8 huruf hex kapital
const newQrToken = () => crypto.randomBytes(4).toString('hex').toUpperCase()

// Dipakai lookup dan simpan, biar alasan ditolaknya selalu sama
const checkMember = async (member, today) => {
  const status = await getMembershipStatus(member.id)
  const last = await prisma.checkin.findFirst({ where: { memberId: member.id }, orderBy: { checkedInAt: 'desc' } })

  let blocked = null
  if (status.status === 'none') blocked = 'Member belum punya membership'
  else if (status.status === 'expired') blocked = 'Membership sudah habis'
  else if (last && last.checkinDate.getTime() === today.getTime()) blocked = 'Member sudah check-in hari ini'

  return { ...status, lastCheckinAt: last ? last.checkedInAt : null, blocked }
}

// Belum nyimpan apa-apa, cuma buat petugas nyocokin wajah sama foto
router.post('/checkins/lookup', validateBody(lookupSchema), async (req, res) => {
  const found = await findMember(req.body)
  const result = await checkMember(found, todayWita())
  const member = { id: found.id, memberCode: found.memberCode, fullName: found.fullName, photoUrl: found.photoUrl }
  res.json({ status: 'success', data: { member, ...result } })
})

router.post('/checkins', validateBody(lookupSchema), async (req, res) => {
  const { qrValue } = req.body
  const staffId = req.user.id
  const today = todayWita()
  const member = await findMember(req.body)

  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'admin', isActive: true },
  })
  if (!staff) {
    throw new ClientError('Staf tidak ditemukan')
  }

  const { blocked } = await checkMember(member, today)
  if (blocked) {
    throw new ClientError(blocked)
  }

  const checkin = await prisma.checkin.create({
    data: { memberId: member.id, checkinDate: today, method: qrValue ? 'qr' : 'manual', checkedInBy: staffId },
    include: withNames,
  }).catch((err) => {
    // Dua petugas scan barengan, yang kedua kena unique per hari
    if (err.code === 'P2002') throw new ClientError('Member sudah check-in hari ini')
    throw err
  })

  await prisma.member.update({ where: { id: member.id }, data: { qrToken: newQrToken() } })

  res.status(201).json({ status: 'success', message: 'Check-in berhasil', data: { checkin: formatCheckin(checkin) } })
})

// Daftar hadir satu hari, default hari ini
router.get('/checkins', async (req, res) => {
  const { date } = req.query
  const day = date ? new Date(date) : todayWita()
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()))) {
    throw new ClientError('Tanggal harus berformat YYYY-MM-DD')
  }

  const checkins = await prisma.checkin.findMany({
    where: { checkinDate: day },
    orderBy: { checkedInAt: 'desc' },
    include: withNames,
  })
  res.json({ status: 'success', data: { date: toDateOnly(day), checkins: checkins.map(formatCheckin) } })
})

router.get('/members/:id/checkins', async (req, res) => {
  const { id } = req.params
  const member = isUuid(id) ? await prisma.member.findUnique({ where: { id } }) : null
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }

  const checkins = await prisma.checkin.findMany({
    where: { memberId: id },
    orderBy: { checkedInAt: 'desc' },
    include: withNames,
  })
  res.json({ status: 'success', data: { checkins: checkins.map(formatCheckin) } })
})

// Buat check-in yang salah orang, dihapus beneran karena gak dirujuk tabel lain
router.delete('/checkins/:id', async (req, res) => {
  const { id } = req.params
  const checkin = isUuid(id) ? await prisma.checkin.findUnique({ where: { id } }) : null
  if (!checkin) {
    throw new NotFoundError('Check-in tidak ditemukan')
  }

  await prisma.checkin.delete({ where: { id } })
  res.json({ status: 'success', message: 'Check-in berhasil dihapus' })
})

module.exports = router
