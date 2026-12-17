const app = require('./app')
const config = require('./config')

app.listen(config.port, () => {
  console.log(`Server berjalan pada http://localhost:${config.port} (${config.nodeEnv})`)
})
