const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { todayWita, toDateOnly } = require('../utils/date')

const router = express.Router()

const datePattern = /^\d{4}-\d{2}-\d{2}$/

// Dipakai buat tambah dan edit, email dan password member nyusul bareng fitur login
const memberSchema = Joi.object({
  fullName: Joi.string().trim().max(100).required().label('Nama'),
  phone: Joi.string().trim().pattern(/^[0-9+\-\s]{8,20}$/).required().label('Nomor telepon')
    .messages({ 'string.pattern.base': 'Nomor telepon tidak valid' }),
  address: Joi.string().trim().max(500).required().label('Alamat'),
  gender: Joi.string().valid('male', 'female').allow(null).label('Jenis kelamin'),
  birthDate: Joi.string().pattern(datePattern).allow(null).label('Tanggal lahir'),
  joinedAt: Joi.string().pattern(datePattern).label('Tanggal bergabung'),
  photoUrl: Joi.string().trim().max(500).allow('', null).label('Foto'),
  isActive: Joi.boolean().label('Status aktif'),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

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
    membershipStatus,
    membershipEndDate: latest ? toDateOnly(latest.endDate) : null,
    createdAt: m.createdAt,
  }
}

const findMemberOrThrow = async (id) => {
  const member = isUuid(id)
    ? await prisma.member.findUnique({ where: { id }, include: withLatestMembership })
    : null
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  return member
}

// Lanjut dari kode terakhir, jadi GPA-0007 setelah GPA-0006
const nextMemberCode = async () => {
  const last = await prisma.member.findFirst({ orderBy: { memberCode: 'desc' } })
  const number = last ? Number(last.memberCode.split('-')[1]) : 0
  return `GPA-${String(number + 1).padStart(4, '0')}`
}

// isActive dari form disimpan sebagai deletedAt
const toData = (body) => {
  const { isActive, ...data } = body
  data.photoUrl = data.photoUrl || null
  if (data.birthDate) data.birthDate = new Date(data.birthDate)
  if (data.joinedAt) data.joinedAt = new Date(data.joinedAt)
  if (isActive !== undefined) data.deletedAt = isActive ? null : new Date()
  return data
}

// ?search= cari di nama, kode, atau no HP, ?active=true buat yang masih aktif aja
router.get('/', async (req, res) => {
  const search = (req.query.search || '').trim()
  const where = {}
  if (req.query.active === 'true') {
    where.deletedAt = null
  }
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: 'insensitive' } },
      { memberCode: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search } },
    ]
  }

  const members = await prisma.member.findMany({ where, orderBy: { memberCode: 'asc' }, include: withLatestMembership })
  res.json({ status: 'success', data: { members: members.map(formatMember) } })
})

router.get('/:id', async (req, res) => {
  const member = await findMemberOrThrow(req.params.id)
  res.json({ status: 'success', data: { member: formatMember(member) } })
})

router.post('/', validateBody(memberSchema), async (req, res) => {
  const data = toData(req.body)
  data.memberCode = await nextMemberCode()
  if (!data.joinedAt) data.joinedAt = todayWita()

  const member = await prisma.member.create({ data, include: withLatestMembership })
  res.status(201).json({ status: 'success', message: 'Member berhasil ditambahkan', data: { member: formatMember(member) } })
})

router.put('/:id', validateBody(memberSchema), async (req, res) => {
  const { id } = await findMemberOrThrow(req.params.id)
  const member = await prisma.member.update({ where: { id }, data: toData(req.body), include: withLatestMembership })
  res.json({ status: 'success', message: 'Member berhasil diperbarui', data: { member: formatMember(member) } })
})

// Gak dihapus beneran, riwayat bayar dan check-in masih kepake buat analisis
router.delete('/:id', async (req, res) => {
  const { id } = await findMemberOrThrow(req.params.id)
  await prisma.member.update({ where: { id }, data: { deletedAt: new Date() } })
  res.json({ status: 'success', message: 'Member berhasil dinonaktifkan' })
})

module.exports = router
