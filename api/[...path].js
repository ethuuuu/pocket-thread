// Vercel function adapter for the existing HTTP routes.
const { createApp } = require('../server');

const { server } = createApp();

module.exports = (req, res) => server.emit('request', req, res);
