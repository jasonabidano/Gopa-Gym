const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { requireAdmin } = require('../middlewares/auth')

const router = express.Router()

// Dipakai buat tambah dan edit
const packageSchema = Joi.object({
  name: Joi.string().trim().max(100).required().label('Nama paket'),
  durationDays: Joi.number().integer().min(1).max(3650).required().label('Durasi'),
  price: Joi.number().integer().min(1).required().label('Harga'),
  description: Joi.string().trim().max(500).allow('', null).label('Deskripsi'),
  isActive: Joi.boolean().label('Status aktif'),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

// id yang bukan UUID pasti gak ada di database, jadi langsung 404
const findPackageOrThrow = async (id) => {
  const pkg = isUuid(id) ? await prisma.package.findUnique({ where: { id } }) : null
  if (!pkg) {
    throw new NotFoundError('Paket tidak ditemukan')
  }
  return pkg
}

// ?active=true buat dropdown pilih paket, tanpa itu buat halaman kelola paket
router.get('/', async (req, res) => {
  const where = req.query.active === 'true' ? { isActive: true } : {}
  const packages = await prisma.package.findMany({
    where,
    orderBy: [{ isActive: 'desc' }, { price: 'asc' }],
  })
  res.json({ status: 'success', data: { packages } })
})

// Cuma daftar paket di atas yang boleh tanpa login, sisanya khusus admin
router.use(requireAdmin)

router.get('/:id', async (req, res) => {
  const pkg = await findPackageOrThrow(req.params.id)
  res.json({ status: 'success', data: { package: pkg } })
})

router.post('/', validateBody(packageSchema), async (req, res) => {
  const pkg = await prisma.package.create({ data: req.body })
  res.status(201).json({ status: 'success', message: 'Paket berhasil ditambahkan', data: { package: pkg } })
})

router.put('/:id', validateBody(packageSchema), async (req, res) => {
  await findPackageOrThrow(req.params.id)
  const pkg = await prisma.package.update({ where: { id: req.params.id }, data: req.body })
  res.json({ status: 'success', message: 'Paket berhasil diperbarui', data: { package: pkg } })
})

// Dihapus permanen hanya kalau belum pernah dipakai membership. Kalau sudah, riwayatnya ikut rusak, jadi cukup dinonaktifkan
router.delete('/:id', async (req, res) => {
  const pkg = await findPackageOrThrow(req.params.id)
  const used = await prisma.membership.count({ where: { packageId: pkg.id } })
  if (used > 0) {
    throw new ClientError('Paket sudah dipakai di riwayat membership, tidak bisa dihapus. Nonaktifkan saja.', 400)
  }
  await prisma.package.delete({ where: { id: pkg.id } })
  res.json({ status: 'success', message: 'Paket berhasil dihapus' })
})

module.exports = router
