'use strict';

// Saves the responses of one form as a CSV file on this computer. Nothing here uses the network.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { cleanFileName, encodeCsvFile, ensureExtension } = require('./file-service');

// The file is written beside its final place and then moved, so a save that stops halfway leaves an older file whole.
async function writeWhole(filePath, data) {
  const draft = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${crypto.randomUUID()}.tmp`);
  try {
    await fs.writeFile(draft, data, { flag: 'wx' });
    await fs.rename(draft, filePath);
  } catch (error) {
    await fs.rm(draft, { force: true });
    throw error;
  }
}

async function saveResponses(request, askWhere) {
  if (!request || typeof request.title !== 'string' || !Array.isArray(request.rows) || !request.rows.length) {
    throw new Error('A form with a response table is required.');
  }
  const data = encodeCsvFile(request.rows);
  const answer = await askWhere({
    defaultPath: `${cleanFileName(request.title)}.csv`,
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (answer.canceled || !answer.filePath) return { canceled: true };
  await writeWhole(ensureExtension(answer.filePath, 'csv'), data);
  return { canceled: false };
}

module.exports = { saveResponses };
