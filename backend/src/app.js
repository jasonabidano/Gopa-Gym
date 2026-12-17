const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const config = require('./config')
const routes = require('./routes')
const { NotFoundError } = require('./errors')
const errorHandler = require('./middlewares/errorHandler')

const app = express()

// CORS_ORIGIN kosong = semua origin boleh. Pas deploy wajib diisi
const corsOrigin = config.corsOrigins.length > 0 ? config.corsOrigins : '*'

app.use(helmet())
app.use(cors({ origin: corsOrigin }))
app.use(express.json())

app.use('/api/v1', routes)

// Route gak ketemu
app.use((req, res, next) => {
  next(new NotFoundError('Endpoint tidak ditemukan'))
})
app.use(errorHandler)

module.exports = app
