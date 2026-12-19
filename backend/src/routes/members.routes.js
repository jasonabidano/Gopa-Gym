const express = require('express')
const Joi = require('joi')
const bcrypt = require('bcryptjs')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { todayWita } = require('../utils/date')
const { withLatestMembership, formatMember } = require('../services/member')

const router = express.Router()

const datePattern = /^\d{4}-\d{2}-\d{2}$/

// Dipakai buat tambah dan edit
const memberSchema = Joi.object({
  fullName: Joi.string().trim().max(100).required().label('Nama'),
  phone: Joi.string().trim().pattern(/^[0-9+\-\s]{8,20}$/).required().label('Nomor telepon')
    .messages({ 'string.pattern.base': 'Nomor telepon tidak valid' }),
  address: Joi.string().trim().max(500).required().label('Alamat'),
  gender: Joi.string().valid('male', 'female').allow(null).label('Jenis kelamin'),
  birthDate: Joi.string().pattern(datePattern).allow(null).label('Tanggal lahir'),
  joinedAt: Joi.string().pattern(datePattern).label('Tanggal bergabung'),
  isActive: Joi.boolean().label('Status aktif'),
  // Akun login opsional, member tanpa akun tetap bisa check-in lewat petugas
  email: Joi.string().trim().lowercase().email().max(255).label('Email'),
  password: Joi.string().min(8).label('Password'),
})
  .and('email', 'password')
  .messages({ 'object.and': 'Email dan password harus diisi bersamaan' })

const isUuid = (value) => !Joi.string().uuid().validate(value).error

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

// Hasilnya nested create, jadi akun ikut kesimpan bareng data member
const newMemberAccount = async (email, password, name) => {
  const emailOwner = await prisma.user.findUnique({ where: { email } })
  if (emailOwner) {
    throw new ClientError('Email sudah digunakan akun lain')
  }
  return {
    create: {
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'member',
    },
  }
}

// isActive dari form disimpan sebagai deletedAt
const toData = (body) => {
  const { isActive, ...data } = body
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
  const { email, password, ...body } = req.body
  const data = toData(body)
  data.memberCode = await nextMemberCode()
  if (!data.joinedAt) data.joinedAt = todayWita()

  if (email) {
    data.user = await newMemberAccount(email, password, data.fullName)
  }

  const member = await prisma.member.create({ data, include: withLatestMembership })
  res.status(201).json({ status: 'success', message: 'Member berhasil ditambahkan', data: { member: formatMember(member) } })
})

// Member lama yang daftar sebelum ada akun login bisa dikasih akun lewat edit
router.put('/:id', validateBody(memberSchema), async (req, res) => {
  const { email, password, ...body } = req.body
  const { id, userId } = await findMemberOrThrow(req.params.id)
  const data = toData(body)

  if (email) {
    // Akun yang udah ada gak diganti lewat edit, biar login member gak berubah diam-diam
    if (userId) {
      throw new ClientError('Member sudah memiliki akun login')
    }
    data.user = await newMemberAccount(email, password, data.fullName)
  }

  const member = await prisma.member.update({ where: { id }, data, include: withLatestMembership })
  res.json({ status: 'success', message: 'Member berhasil diperbarui', data: { member: formatMember(member) } })
})

// Gak dihapus beneran, riwayat bayar dan check-in masih kepake buat analisis
router.delete('/:id', async (req, res) => {
  const { id } = await findMemberOrThrow(req.params.id)
  await prisma.member.update({ where: { id }, data: { deletedAt: new Date() } })
  res.json({ status: 'success', message: 'Member berhasil dinonaktifkan' })
})

module.exports = router
