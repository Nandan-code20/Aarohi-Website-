const config = require('./config');
const { createApp } = require('./app');
const app = createApp({ limitScale: config.rateLimitScale });
app.listen(config.port, () => console.log(`Aarohi server on ${config.appUrl} (port ${config.port}, ${config.nodeEnv})`));
