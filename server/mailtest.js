/* Sends one test email the same way the game sends sign-in links.
   node --env-file=/etc/spacecity.env mailtest.js you@example.com */
'use strict';
const { settings, makeMailer } = require('./server.js'), { GAME } = require('../js/rules.js'), to = process.argv[2];
(async () => {
  const cfg = settings(); if (!to || !to.includes('@')) throw new Error('Give the address to send to.'); if (!cfg.smtp) throw new Error('Email is not set up in the settings file.');
  const r = await makeMailer(cfg.smtp).sendMail({ from: cfg.smtp.from, to, subject: GAME.name + ' test', text: `This is a test from ${cfg.origin}. If it reached your inbox, sign-in links will too.\n` });
  console.log('Handed over for sending:', r.response);
})().catch(e => { console.error(e.message); process.exit(1); });
