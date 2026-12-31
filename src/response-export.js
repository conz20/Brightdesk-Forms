'use strict';

// Saves the responses of one form as a CSV file on this computer. Nothing here uses the network.
const fs = require('node:fs/promises');
const { cleanFileName, encodeCsvFile, ensureExtension } = require('./file-service');
const { writeFileSafely } = require('./safe-save');

// Use the same flushed, atomic writer as the other Brightdesk file exports.
async function writeWhole(filePath, data, io = fs) {
  await writeFileSafely(filePath, data, io);
}

async function saveResponses(request, askWhere, io = fs) {
  if (!request || typeof request.title !== 'string' || !Array.isArray(request.rows) || !request.rows.length) {
    throw new Error('A form with a response table is required.');
  }
  const data = encodeCsvFile(request.rows);
  const answer = await askWhere({
    defaultPath: `${cleanFileName(request.title)}.csv`,
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (answer.canceled || !answer.filePath) return { canceled: true };
  await writeWhole(ensureExtension(answer.filePath, 'csv'), data, io);
  return { canceled: false };
}

module.exports = { saveResponses };
