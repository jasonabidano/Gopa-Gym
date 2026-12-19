const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { requireAdmin } = require('../middlewares/auth')

const router = express.Router()

const photoSchema = Joi.object({
  photo: Joi.string().pattern(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/).required().label('Foto')
    .messages({ 'string.pattern.base': 'Foto harus berupa gambar JPG, PNG, atau WEBP' }),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

const findMemberOrThrow = async (id) => {
  const member = isUuid(id) ? await prisma.member.findUnique({ where: { id } }) : null
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  return member
}

// Gak pakai token, soalnya tag <img> di frontend gak bisa ngirim header login
router.get('/members/:id/photo', async (req, res) => {
  const { id } = req.params
  const photo = isUuid(id) ? await prisma.memberPhoto.findUnique({ where: { memberId: id } }) : null
  if (!photo) {
    throw new NotFoundError('Foto tidak ditemukan')
  }

  // Aman di-cache lama, link-nya ganti ?v= tiap upload
  res.set('Cache-Control', 'private, max-age=31536000')
  // Frontend pas dev beda port, default helmet (same-origin) bakal ngeblok gambarnya
  res.set('Cross-Origin-Resource-Policy', 'same-site')
  res.type(photo.mimeType)
  res.send(Buffer.from(photo.data))
})

router.put('/members/:id/photo', requireAdmin, validateBody(photoSchema), async (req, res) => {
  const { id } = await findMemberOrThrow(req.params.id)

  // Bentuknya data:image/jpeg;base64,xxxx
  const [header, base64] = req.body.photo.split(',')
  const mimeType = header.replace('data:', '').replace(';base64', '')
  const data = Buffer.from(base64, 'base64')
  if (data.length > 500 * 1024) {
    throw new ClientError('Ukuran foto maksimal 500 KB')
  }

  // ?v= ganti tiap upload biar browser gak nampilin foto lama dari cache
  const photoUrl = `/api/v1/members/${id}/photo?v=${Date.now()}`

  // Foto dan link-nya disimpan sekalian biar link-nya gak pernah nunjuk ke foto yang gak ada
  await prisma.member.update({
    where: { id },
    data: {
      photoUrl,
      photo: {
        upsert: {
          create: { mimeType, data },
          update: { mimeType, data },
        },
      },
    },
  })

  res.json({ status: 'success', message: 'Foto berhasil disimpan', data: { photoUrl } })
})

router.delete('/members/:id/photo', requireAdmin, async (req, res) => {
  const { id } = await findMemberOrThrow(req.params.id)
  const photo = await prisma.memberPhoto.findUnique({ where: { memberId: id } })
  if (!photo) {
    throw new NotFoundError('Foto tidak ditemukan')
  }

  await prisma.member.update({
    where: { id },
    data: { photoUrl: null, photo: { delete: true } },
  })

  res.json({ status: 'success', message: 'Foto berhasil dihapus' })
})

module.exports = router
