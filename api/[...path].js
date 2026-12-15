// Vercel function adapter for the existing HTTP routes.
const { createApp } = require('../server');

const { server, drain } = createApp();

module.exports = async (req, res) => {
  const finished = new Promise((resolve, reject) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    res.once('error', reject);
  });
  server.emit('request', req, res);
  await finished;
  await drain();
};
