'use strict';

// Runs the offline acceptance cases of the Brightdesk offline-first test matrix against the INSTALLED Brightdesk
// Forms, the program a customer gets from the installer. The internet is replaced by a stand-in that refuses every
// request (or, once "connected", lets a secure connection begin and then hangs up) and keeps the first bytes of
// each one, so the check can prove which places were asked for and that no customer words went with them.
//
// Cases (see docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md in Brightdesk-suite):
//   OF-003 build and edit a form, refuse an answer that breaks a rule, collect responses (with a local file),
//          view and delete responses, build the response table for export, dictation with the bundled speech model
//   OF-004 a local file comes in through the real file field of a File question; a Word document's questions are
//          read by Forms' own reader and become a form; the response table is made locally; a Word file is chosen
//          in the system's Open window (New form > From a Word file) and becomes a form, and the responses are
//          written to a CSV file through File > Export and the system's Save window
//   OF-005 a save that fails at Forms' own write to local storage keeps the last good forms and the change on
//          screen, and the next save stores everything
//   OF-007 the update check and an optional font download fail cleanly while work carries on and saves
//   OF-008 after reconnecting, the optional action works again and nothing is repeated by itself
//   OF-010 unique marker words in forms, answers, file names and folders never appear in any request
//   OF-011 bundled fonts and language packs work offline; a language that is not provided only affects itself
//   OF-012 forms kept with only the fields of the first storage format open and take new responses
//
// usage: node scripts/verify-installed-acceptance.js <path to the installed program> [--report=<file>] [--label=<text>]

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome } = require('./verify-offline-work.js');

const KEY = 'brightdesk-forms-v1';

// Looks for any of the words in what the stand-in internet received, in the spellings a request could carry them.
function findWords(carried, words) {
  const found = [];
  for (const { target, bytes } of carried) {
    const texts = [bytes.toString('latin1'), bytes.toString('utf8'), bytes.toString('utf16le')];
    for (const word of words) {
      const spellings = [word, encodeURIComponent(word), word.replace(/ /g, '+')];
      if (texts.some(text => spellings.some(spelling => text.includes(spelling)))) found.push({ target, word });
    }
  }
  return found;
}

// The HTML that Forms' Word import makes from a .docx: a title, a numbered question and one with two choices.
function wordHtml(marker) {
  return [
    `<p><strong>Imported survey ${marker}</strong></p>`,
    `<p>1. Your team ${marker}-word</p>`,
    `<p>2. Favourite season ${marker}</p>`,
    `<p>a) Spring ${marker}</p>`,
    `<p>b) Autumn ${marker}</p>`
  ].join('');
}

// Answers the system's Open and Save windows inside the program's main process, as a person would, with the files this
// check chose. It runs there through Node's inspector (--inspect), so nothing in Brightdesk Forms is changed for the
// test. Each chosen file answers one window, in order; any other window is cancelled. Every window asked for is noted,
// so the check sees which windows Forms really opened.
function answerSystemWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestWindows ||= { own: { save: dialog.showSaveDialog, open: dialog.showOpenDialog } });
  store.asked = [];
  const queue = { save: [...(chosen?.save || [])], open: [...(chosen?.open || [])] };
  const reply = kind => async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue[kind].shift() || null;
    store.asked.push({
      kind,
      title: String(options.title || ''),
      defaultPath: String(options.defaultPath || ''),
      extensions: (options.filters || []).flatMap(filter => filter.extensions || []),
      answered: file
    });
    if (!file) return kind === 'save' ? { canceled: true } : { canceled: true, filePaths: [] };
    return kind === 'save' ? { canceled: false, filePath: file } : { canceled: false, filePaths: [file] };
  };
  dialog.showSaveDialog = reply('save');
  dialog.showOpenDialog = reply('open');
  return true;
}

// Puts the program's own Open and Save windows back.
function restoreSystemWindows(electron) {
  const store = globalThis.brightdeskTestWindows;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own.save;
  electron.dialog.showOpenDialog = store.own.open;
  return true;
}

const inMain = action => `value => (${action})(process.mainModule.require('electron'), value)`;

// Reads a CSV file as Forms writes it (UTF-8 with a byte-order mark) into rows of cells.
function readCsv(bytes) {
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

class Cases {
  constructor() {
    this.results = [];
  }

  record(id, result, observed) {
    this.results.push({ id, result, observed });
    console.log(`${id}: ${result} - ${observed}`);
  }

  async check(id, what, steps) {
    try {
      const observed = await steps();
      // A known product gap is recorded as one, without stopping the rest; it is never counted as a pass.
      if (observed?.gap) this.record(id, 'Gap', observed.gap);
      else if (observed?.notRun) this.record(id, 'Not run', observed.notRun);
      else this.record(id, 'Pass', observed || what);
    } catch (error) {
      this.record(id, 'Fail', `${what}: ${error.message}`);
    }
  }

  failed() {
    return this.results.filter(item => item.result === 'Fail');
  }
}

// Accepts the Terms when the program asks for them (Linux packages do on first launch) and opens the work window.
async function openProduct(program, profile, internet) {
  const port = await freePort();
  const mainPort = await freePort();
  const child = start(program, profile, port, internet.port, [`--inspect=127.0.0.1:${mainPort}`]);
  const first = await Page.open(port, /(terms|index)\.html/i);
  // The window is listed before its page has loaded, so wait for its own address.
  const address = await until('the first window to load', async () => {
    const href = await first.run('() => location.href');
    return href !== 'about:blank' && href;
  });
  if (/terms\.html/i.test(address)) {
    await until('the Terms', () =>
      first.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
    );
  }
  first.close();
  const page = await Page.open(port, /index\.html/i);
  await until(
    'Brightdesk Forms to finish opening',
    () => page.run("() => document.readyState === 'complete' && !!window.BrightdeskFormsUI && !!window.BrightdeskFrame?.isStarted?.() && !!document.getElementById('forms-wrap')"),
    60
  );
  page.mainPort = mainPort;
  await pause(1500);
  await leaveHome(page);
  return { child, page };
}

const kept = page => page.run(`() => localStorage.getItem('${KEY}') || ''`);
const current = page => page.run('() => JSON.parse(JSON.stringify(window.BrightdeskFormsUI.current()))');

// Clicks one of the product's own controls, also one shown only while the pointer is over its card.
const press = (page, selector, what = selector) =>
  until(`the ${what}`, () =>
    page.run(`selector => {
      const item = document.querySelector(selector);
      if (!item || item.disabled) return false;
      item.click();
      return true;
    }`, selector)
  );

// Clicks a visible button whose words contain the text, inside the given part of the window.
const pressContaining = (page, within, words) =>
  until(`a button with "${words}"`, () =>
    page.run(`(within, words) => {
      const button = [...document.querySelectorAll(within + ' button')].find(item => item.getClientRects().length && !item.disabled && item.textContent.includes(words));
      if (!button) return false;
      button.click();
      return true;
    }`, within, words)
  );

// File > the page of the left rail, as a person clicks it.
async function openFilePage(page, id) {
  await page.click('File');
  await until(`the File ${id} page`, () =>
    page.run(`id => {
      const rail = document.querySelector('.bd-file-area:not([hidden]) .bd-file-rail button[data-page="' + id + '"]');
      if (!rail) return false;
      rail.click();
      return rail.getAttribute('aria-current') === 'page';
    }`, id)
  );
}

// Leaves the File area with Esc, as a person does, if it is still open.
const FILE_OPEN = "() => [...document.querySelectorAll('.bd-file-area')].some(area => !area.hidden && area.getClientRects().length > 0)";
async function closeFileArea(page) {
  await until('the File area to close', async () => {
    if (!(await page.run(FILE_OPEN))) return true;
    await page.press('Escape');
    return false;
  }, 15);
}

const openTab = (page, tab) => press(page, `[data-forms-tab="${tab}"]`, `${tab} tab`);

// Picks a form in the "My forms" list, as a person would, and waits for it to be on show.
async function pickForm(page, title) {
  await until(`the form "${title}" in the list`, () =>
    page.run(`title => {
      const item = [...document.querySelectorAll('#forms-sidebar-items button')].find(entry => entry.textContent === title);
      if (!item) return false;
      item.click();
      return window.BrightdeskFormsUI.current()?.title === title;
    }`, title)
  );
}

// Changes a form's title or description in its own box; leaving the box saves it, as in the product.
async function setDetail(page, id, words) {
  await page.run(`(id, words) => {
    const box = document.getElementById(id);
    box.value = words;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  }`, id, words);
}

// Adds a question with the product's own "Add a … question" button and types its words into its card.
async function addQuestion(page, caption, label) {
  const before = (await current(page)).questions.length;
  await press(page, `.forms-add button[aria-label="${caption}"]`, `"${caption}" button`);
  const question = await until('the new question', async () => {
    const form = await current(page);
    return form.questions.length === before + 1 && form.questions.at(-1);
  });
  await page.type(`.forms-question-card[data-id="${question.id}"] [data-part="label"]`, label);
  await page.press('Tab');
  await until(`the question "${label}" to be kept`, async () => (await kept(page)).includes(label), 15);
  return question.id;
}

async function renameChoice(page, id, place, words) {
  await page.type(`.forms-question-card[data-id="${id}"] [data-part="options-${place}"]`, words);
  await page.press('Tab');
  await until(`the choice "${words}" to be kept`, async () => (await kept(page)).includes(words), 15);
}

// Fills in the open Preview, as a person would, and sends it with the form's own Submit.
async function answerForm(page, { textId, text, choiceId, choice, fileId, file }) {
  if (text !== undefined) {
    await page.type(`#forms-response-form input[name="${textId}"]`, text);
  }
  if (choice !== undefined)
    await press(page, `#forms-response-form input[type="radio"][name="${choiceId}"][value="${choice.replace(/"/g, '\\"')}"]`, `choice "${choice}"`);
  if (file) {
    const { root } = (await page.send('DOM.getDocument', { depth: -1 })).result;
    const { nodeId } = (await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: `#forms-response-form [data-question="${fileId}"] input[type="file"]` })).result;
    if (!nodeId) throw new Error('The file field of the File question is missing.');
    await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    await until('the chosen file in the answer', () => page.run(`name => [...document.querySelectorAll('#forms-response-form .forms-files li')].some(item => item.textContent.includes(name))`, path.basename(file)), 20);
  }
  const before = (await current(page)).responses.length;
  await page.run("() => document.getElementById('forms-response-form').requestSubmit()");
  await until('the response to be collected', async () => (await current(page)).responses.length === before + 1, 15);
}

// One second of a quiet tone, made here, so dictation has real sound to work on without a microphone.
const DICTATE = `async () => {
  const sound = new Float32Array(16000);
  for (let i = 0; i < sound.length; i += 1) sound[i] = 0.05 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  await window.brightdesk.startSpeech();
  try {
    const words = await window.brightdesk.recogniseSpeech(sound);
    return { started: true, answered: typeof words === 'string', words };
  } finally {
    await window.brightdesk.stopSpeech();
  }
}`;

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const reportFile = process.argv.find(item => item.startsWith('--report='))?.slice('--report='.length);
  const label = process.argv.find(item => item.startsWith('--label='))?.slice('--label='.length) || 'installed program';

  const M = `BDF${crypto.randomBytes(5).toString('hex')}`;
  // Every place customer words appear: forms, questions, answers, a file, and the folders on this computer.
  const words = {
    form: `Survey ${M}`,
    description: `About ${M} alpha`,
    textQuestion: `Your name ${M}`,
    choiceQuestion: `Pick one ${M}`,
    choiceA: `Yes ${M}`,
    choiceB: `No ${M}`,
    fileQuestion: `Your file ${M}`,
    answerOne: `Answer one ${M}`,
    answerTwo: `Answer two ${M}`,
    answerThree: `Answer three ${M}`,
    failedSave: `Edit while saving failed ${M}`,
    afterFailure: `Survey kept ${M}`,
    typedWhileFailing: `Typed while offline ${M}`,
    earlier: `Earlier form ${M}`,
    earlierAnswer: `Earlier answer ${M}`,
    laterAnswer: `Later answer ${M}`
  };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `brightdesk-accept-${M}-`));
  const profile = path.join(work, 'customer');
  const earlierProfile = path.join(work, 'earlier-customer');
  const attachment = path.join(work, `attachment ${M}.txt`);
  const attachmentWords = `Attachment words ${M}-file`;
  fs.writeFileSync(attachment, attachmentWords);

  const cases = new Cases();
  const internet = await standInInternet();
  let child;
  let page;
  let fontAskedAt = Infinity;
  const ids = {};
  const report = { product: 'Brightdesk Forms', label, program, platform: `${os.type()} ${os.release()} ${os.version?.() || ''} (${process.platform} ${process.arch})`, commit: process.env.GITHUB_SHA || null, startedAt: new Date().toISOString() };
  try {
    // ---------- First launch: offline from the start ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-003', 'Build and edit a form, refuse a wrong answer, collect, view and delete responses, make the response table', async () => {
      // A new blank form through the New form window.
      await page.click('New form');
      await page.type('.forms-new-dialog input[type="text"]', words.form);
      await page.click('Create');
      await until('the new form', async () => (await current(page))?.title === words.form);
      await setDetail(page, 'forms-description-input', words.description);
      await until('the description to be kept', async () => (await kept(page)).includes(words.description), 15);
      // Three questions: a required text, a choice with its own words, and a file.
      ids.text = await addQuestion(page, 'Add a Text question', words.textQuestion);
      await press(page, `.forms-question-card[data-id="${ids.text}"] [data-part="required"]`, 'Required box');
      await until('the question to be required', async () => (await current(page)).questions[0].required === true);
      ids.choice = await addQuestion(page, 'Add a Choice question', words.choiceQuestion);
      await renameChoice(page, ids.choice, 0, words.choiceA);
      await renameChoice(page, ids.choice, 1, words.choiceB);
      ids.file = await addQuestion(page, 'Add a File question', words.fileQuestion);
      // Organise: the choice question moves above the text question.
      await press(page, `.forms-question-card[data-id="${ids.choice}"] button[data-part="Move up"]`, 'Move up button');
      const order = await until('the question order to change', async () => {
        const labels = (await current(page)).questions.map(question => question.label);
        return labels[0] === words.choiceQuestion && labels;
      });

      // Validation: Submit with the required question empty is refused, with the product's own message.
      await page.click('Preview');
      await until('the form in Preview', () => page.run(`id => !!document.querySelector('#forms-response-form [data-question="' + id + '"]')`, ids.text));
      await page.run("() => document.getElementById('forms-response-form').requestSubmit()");
      const refused = await until('the answer to be refused', () => page.run(`id => document.querySelector('#forms-response-form [data-question="' + id + '"] .forms-wrong')?.textContent`, ids.text));
      if ((await current(page)).responses.length) throw new Error('A response with a required answer missing was collected.');

      // Three responses, the first with a local file attached through the real file field.
      await answerForm(page, { textId: ids.text, text: words.answerOne, choiceId: ids.choice, choice: words.choiceA, fileId: ids.file, file: attachment });
      for (const [text, choice] of [[words.answerTwo, words.choiceB], [words.answerThree, words.choiceA]]) {
        await page.click('Fill in again');
        await answerForm(page, { textId: ids.text, text, choiceId: ids.choice, choice });
      }
      const fileOk = await page.run(`async (id, wanted) => {
        const response = window.BrightdeskFormsUI.current().responses[0];
        const file = await window.BrightdeskFormsFiles.read(response.answers[id][0].id);
        return file ? (await file.text()) === wanted : false;
      }`, ids.file, attachmentWords);
      if (!fileOk) throw new Error('The attached file was not kept on this device.');

      // View and manage: the responses are listed, and the third one is deleted.
      await openTab(page, 'responses');
      const listed = await until('the responses to be listed', () =>
        page.run(`wanted => {
          const text = document.getElementById('forms-response-list').innerText;
          return wanted.every(word => text.includes(word)) && document.querySelectorAll('#forms-response-list .forms-response-card').length;
        }`, [words.answerOne, words.answerTwo, words.answerThree, path.basename(attachment)])
      );
      await page.run(`() => {
        window.confirm = () => true;
        [...document.querySelectorAll('#forms-response-list .forms-delete-button')].at(-1).click();
      }`);
      await until('the third response to be deleted', async () => {
        const form = await current(page);
        const text = await kept(page);
        return form.responses.length === 2 && !text.includes(words.answerThree) && text.includes(words.answerTwo);
      }, 15);

      // The table that Save responses as CSV writes, made from the kept responses.
      const table = await page.run('() => window.BrightdeskFormsResults.table(window.BrightdeskFormsUI.current())');
      const flat = JSON.stringify(table);
      if (![words.choiceQuestion, words.textQuestion, words.fileQuestion, words.answerOne, words.answerTwo, words.choiceA, words.choiceB, path.basename(attachment)].every(word => flat.includes(word)) || table.length !== 3)
        throw new Error(`The response table is not right: ${flat.slice(0, 400)}`);
      await until('everything to be kept on this computer', async () => {
        const text = await kept(page);
        return [words.form, words.description, words.textQuestion, words.choiceA, words.choiceB, words.fileQuestion, words.answerOne, words.answerTwo, path.basename(attachment)].every(word => text.includes(word));
      }, 15);
      return `form made and described; a required text question, a choice question with renamed choices and a file question added; questions reordered to ${JSON.stringify(order)}; Submit with the required answer missing was refused ("${refused}"); three responses collected, the first with a local file kept on this device; ${listed} responses listed; one deleted; the response table has a header and 2 rows with every answer and the file name`;
    });

    await cases.check('OF-003/OF-011 dictation', 'Dictation with the bundled speech model and no internet', async () => {
      const asked = internet.asked.length;
      const heard = await page.run(DICTATE);
      if (!heard.started || !heard.answered) throw new Error(JSON.stringify(heard));
      if (internet.asked.length !== asked) throw new Error(`Dictation asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
      const said = heard.words.trim()
        ? `it gave the words ${JSON.stringify(heard.words)} for a synthetic tone, not for speech`
        : 'it produced no words from synthetic sound (expected)';
      return `the bundled speech model started, processed one second of generated sound and stopped without any network request; ${said} - speech recognition itself was not verified. A real microphone was not used: the test computers have none.`;
    });

    await cases.check('OF-004', 'Bring in a local file and a Word document, process them locally and make the response table', async () => {
      // The local file came in through the real file field of the File question in OF-003; it is checked again after the restart.
      const before = (await current(page)).id;
      const made = await page.run(`html => {
        const read = window.BrightdeskFormsWord.read(html);
        const form = window.BrightdeskFormsWord.build(window.BrightdeskFormsService, read);
        window.BrightdeskFormsUI.add(form);
        return { title: form.title, questions: form.questions.map(question => [question.type, question.label, question.options || null]) };
      }`, wordHtml(M));
      if (made.questions.length !== 2 || made.questions[1][0] !== 'choice' || made.questions[1][2]?.length !== 2) throw new Error(`The Word questions were not found: ${JSON.stringify(made)}`);
      await until('the imported form to be kept', async () => (await kept(page)).includes(`${M}-word`), 15);
      await pickForm(page, words.form);
      if ((await current(page)).id !== before) throw new Error('The first form did not open again.');
      return `the file "${path.basename(attachment)}" came in through the File question's own file field and was kept on this device; the questions of a Word document (${JSON.stringify(made.questions)}) were found by Forms' own reader and became the form "${made.title}"; the response table was made locally (OF-003). Choosing a .docx in the system's Open window and writing the CSV file through its Save window are the case "OF-004 Save and Open windows". Forms has no search box.`;
    });

    await cases.check('OF-004 Save and Open windows', 'Choose a Word file in the Open window to make a form, and save the responses as a CSV file through the Save window', async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save and Open windows could not be answered.` };
      }
      const { exportOfficeFile } = require('../src/file-service');
      const folder = path.join(work, `Saved ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const docx = path.join(folder, `Questions ${M}.docx`);
      const csv = path.join(folder, `Responses ${M}.csv`);
      const wordMarker = `${M}docx`;
      // A real Word file, written by Forms' own Word writer, as a customer would have one on their computer.
      await exportOfficeFile({ kind: 'pages', title: `Questions ${M}`, html: wordHtml(wordMarker) }, docx);
      const asked = [];
      const windowsAsked = () => main.run('() => globalThis.brightdeskTestWindows.asked');
      try {
        // New form > From a Word file…, answered in the system's Open window with the .docx.
        const before = (await current(page)).id;
        await main.run(inMain(answerSystemWindows), { open: [docx] });
        await page.click('New form');
        await pressContaining(page, '.forms-new-dialog', 'From a Word file');
        await until("the system's Open window", async () => (await windowsAsked()).length > 0, 20);
        await until('the questions found in the Word file', () => page.run(`() => {
          const box = document.querySelector('.forms-from-word');
          const create = box && [...box.querySelectorAll('button')].find(item => item.textContent.trim() === 'Create');
          if (!create) return false;
          create.click();
          return true;
        }`), 30);
        const made = await until('the form made from the Word file', async () => {
          const form = await current(page);
          return form.id !== before && form.questions.some(question => question.label.includes(`${wordMarker}-word`)) && form;
        }, 20);
        asked.push(...(await windowsAsked()));
        const labels = made.questions.map(question => [question.type, question.label, question.options || null]);
        if (labels.length !== 2 || labels[1][0] !== 'choice' || labels[1][2]?.length !== 2) throw new Error(`The Word file did not give the expected questions: ${JSON.stringify(labels)}`);
        await until('the form from the Word file to be kept', async () => (await kept(page)).includes(`${wordMarker}-word`), 15);

        // Back to the survey with responses; File > Export > Responses as CSV > Save, answered with the CSV file.
        await pickForm(page, words.form);
        await main.run(inMain(answerSystemWindows), { save: [csv] });
        await openFilePage(page, 'export');
        await pressContaining(page, '.bd-file-area', 'Responses as CSV');
        await until('the Save button', () => page.run(`() => {
          const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
          if (!go) return false;
          go.click();
          return true;
        }`), 10);
        await until("the system's Save window", async () => (await windowsAsked()).length > 0, 20);
        const rows = await until('the saved CSV file', () => {
          if (!fs.existsSync(csv)) return false;
          const table = readCsv(fs.readFileSync(csv));
          return table.length === 3 && table;
        }, 30);
        asked.push(...(await windowsAsked()));
        await closeFileArea(page);
        const flat = JSON.stringify(rows);
        if (![words.choiceQuestion, words.textQuestion, words.fileQuestion, words.answerOne, words.answerTwo, words.choiceA, words.choiceB, path.basename(attachment)].every(word => flat.includes(word)))
          throw new Error(`The CSV file lost questions or answers: ${flat.slice(0, 400)}`);
        if (flat.includes(words.answerThree)) throw new Error('The CSV file has the response that was deleted.');
        const leftOver = fs.readdirSync(folder).filter(name => name.endsWith('.tmp'));
        if (leftOver.length) throw new Error(`The CSV save left temporary files: ${leftOver.join(', ')}`);
        const order = asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');
        if (order !== `open:${path.basename(docx)}, save:${path.basename(csv)}`) throw new Error(`Forms asked for other windows than expected: ${order}`);
        if (!asked[0].extensions.includes('docx') || !asked[1].extensions.includes('csv')) throw new Error(`The windows offered other file types: ${JSON.stringify(asked)}`);
        if ((await current(page)).title !== words.form) throw new Error('The survey with responses was not on show after saving the CSV file.');
        return `in the installed program, New form > From a Word file… opened the system's Open window (file types: ${asked[0].extensions.join(', ')}); the test answered it with "${path.basename(docx)}" (made by Forms' own Word writer) and Forms made the form "${made.title}" with the questions ${JSON.stringify(labels)}. File > Export > Responses as CSV > Save opened the system's Save window (file types: ${asked[1].extensions.join(', ')}; suggested "${asked[1].defaultPath}"); answered with "${path.basename(csv)}" in a folder of its own, Forms wrote a CSV file with a header and ${rows.length - 1} rows holding every answer and the attached file's name, without the deleted response and with no temporary file left. The windows were answered inside the program's main process, reached with --inspect, because an unattended test cannot click them.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });

    await cases.check('OF-005', 'A save that fails at its write keeps the last good forms; the change stays and the next save stores it', async () => {
      const good = await kept(page);
      JSON.parse(good);
      await page.run(`key => {
        window.__brightdeskSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name === key) throw new DOMException('The test stopped this write.', 'QuotaExceededError');
          return window.__brightdeskSetItem.call(this, name, value);
        };
      }`, KEY);
      try {
        await setDetail(page, 'forms-description-input', `${words.description} ${words.failedSave}`);
        await until('the product to say it could not save', () => page.run("() => /Could not save/.test((document.getElementById('save-status')?.textContent || '') + (document.getElementById('forms-status')?.textContent || ''))"), 10);
      } finally {
        await page.run('() => { Storage.prototype.setItem = window.__brightdeskSetItem; }');
      }
      const during = await kept(page);
      if (during !== good) throw new Error('The stored forms changed although the write was stopped.');
      JSON.parse(during);
      if (!(await current(page)).description.includes(words.failedSave)) throw new Error('The change was taken off the screen when the save failed.');
      await setDetail(page, 'forms-title-input', words.afterFailure);
      await until('the next save to store everything', async () => {
        const text = await kept(page);
        return text.includes(words.failedSave) && text.includes(words.afterFailure);
      }, 15);
      return 'with Forms\' own write to local storage stopped, the product said it could not save, the stored forms stayed exactly the last good ones and still read correctly, and the change stayed on screen; the next save stored the change and a new one. The restart after a sudden stop is the reopen case. The CSV writer\'s own interruption (a temporary file, then a move) cannot be stopped half way from outside the installed program; "OF-004 Save and Open windows" checks that it writes a whole file and leaves no temporary file.';
    });

    await pause(8000);
    page.close();
    await cutPower(child);

    // ---------- Second launch: offline, same customer ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-002/OF-003 reopen', 'Everything is there after a sudden stop and a restart', async () => {
      const text = await until('the earlier work', async () => {
        const value = await kept(page);
        return [words.afterFailure, words.failedSave, words.textQuestion, words.choiceA, words.choiceB, words.fileQuestion, words.answerOne, words.answerTwo, `${M}-word`].every(word => value.includes(word)) && !value.includes(words.answerThree) && value;
      }, 20);
      await pickForm(page, words.afterFailure);
      await openTab(page, 'responses');
      const shown = await until('the responses on screen', () =>
        page.run(`wanted => {
          const text = document.getElementById('forms-response-list').innerText;
          return wanted.every(word => text.includes(word)) && document.querySelectorAll('#forms-response-list .forms-response-card').length;
        }`, [words.answerOne, words.answerTwo, path.basename(attachment)])
      );
      const file = await page.run(`async id => {
        const response = window.BrightdeskFormsUI.current().responses.find(item => item.answers[id]?.length);
        const kept = response && (await window.BrightdeskFormsFiles.read(response.answers[id][0].id));
        return kept ? kept.text() : null;
      }`, ids.file);
      if (file !== attachmentWords) throw new Error(`The attached file did not survive: ${JSON.stringify(file)}`);
      return `both forms, their questions, ${shown} responses and the attached file were kept (${text.length} characters stored); the deleted response stayed deleted`;
    });

    await cases.check('OF-011', 'Bundled fonts and language packs work offline; a language that is not provided only affects itself', async () => {
      const fonts = await page.run(`async () => {
        const library = await window.brightdeskFonts.call('getLibrary');
        const families = library.value?.families || [];
        const bundled = families.filter(item => item.distribution === 'bundled' && item.status === 'ready');
        const first = bundled.find(item => item.files?.length);
        const face = first && (await window.brightdeskFonts.call('loadFace', first.id, first.files[0].face.id));
        const bytes = face?.value?.byteLength ?? face?.value?.length ?? 0;
        return { bundled: bundled.length, family: first?.family, bytes, error: library.error?.message || face?.error?.message };
      }`);
      if (!fonts.bundled || !fonts.bytes) throw new Error(`Bundled fonts: ${JSON.stringify(fonts)}`);
      // The form's own font menu: a font that comes with Forms is chosen and its letters load from this computer.
      await page.run(`() => {
        const menu = document.getElementById('forms-font-family');
        window.BrightdeskFormsTypography.showFont(menu, 'Roboto');
        menu.dispatchEvent(new Event('change'));
      }`);
      await until('the form font to be kept', async () => (await current(page)).fontFamily === 'Roboto', 15);
      const faces = await page.run(`async () => (await document.fonts.load('16px "Roboto"')).length`);
      if (!faces) throw new Error('The Roboto letters that come with Forms did not load.');
      const languages = await page.run(`async () => {
        const packs = await window.brightdesk.listLanguagePacks();
        const code = (packs.available || []).map(pack => pack.code).find(item => !/^en/i.test(item));
        const installed = code ? await window.brightdesk.installLanguagePack(code) : null;
        const proofing = code ? await window.brightdesk.setProofingLanguage(code) : null;
        let missing;
        try { await window.brightdesk.installLanguagePack('zz-ZZ'); missing = 'accepted'; } catch (error) { missing = error.message; }
        return { offered: (packs.available || []).length, code, installed, proofing, missing };
      }`);
      if (!languages.installed?.ok) throw new Error(`Language pack: ${JSON.stringify(languages)}`);
      if (languages.missing === 'accepted') throw new Error('A language that is not provided was accepted.');
      if (!(await kept(page)).includes(words.answerOne)) throw new Error('The forms changed.');
      return `${fonts.bundled} bundled font families, ${fonts.family} read (${fonts.bytes} bytes); the form font set to Roboto and its letters loaded from this computer (${faces} face(s)); language pack ${languages.code} of ${languages.offered} installed and chosen for proofing (${JSON.stringify(languages.proofing)}); a language that is not provided gave only its own message ("${languages.missing.slice(0, 120)}")`;
    });

    await cases.check('OF-011 spelling', 'A wrong word in a text box gets corrections offline', async () => {
      const set = await page.run("() => window.brightdesk.setProofingLanguage('en-AU')");
      await page.run(`() => {
        const box = document.createElement('textarea');
        box.id = 'spelling-box';
        box.style.cssText = 'position:fixed;left:200px;top:300px;width:600px;height:60px;z-index:2147483647;font:30px sans-serif;padding:0;border:0';
        (document.querySelector('dialog[open]') || document.body).append(box);
      }`);
      let choices = [];
      // The checker of Windows starts with the first word, so type again until it answers.
      for (let i = 0; i < 12 && choices.length < 4; i += 1) {
        await page.run("() => { const box = document.getElementById('spelling-box'); document.querySelector('.bd-spelling-menu')?.hidePopover(); box.value = ''; box.focus(); }");
        for (const key of 'recieved here ') {
          await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
          await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
        }
        await new Promise(done => setTimeout(done, 1000));
        for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 240, y: 318, button: 'right', clickCount: 1 });
        await new Promise(done => setTimeout(done, 500));
        choices = await page.run("() => [...document.querySelectorAll('.bd-spelling-menu button')].map(button => button.textContent)");
      }
      await page.run("() => { document.querySelector('.bd-spelling-menu')?.hidePopover(); document.getElementById('spelling-box').remove(); }");
      if (!choices.includes('received')) throw new Error(`Spelling: ${JSON.stringify({ set, choices })}`);
      return `"recieved" was found wrong and "received" was offered (${set.code || 'the checker of macOS'})`;
    });

    await cases.check('OF-007', 'The update check and a font download fail cleanly offline while work goes on and saves', async () => {
      fontAskedAt = Math.min(fontAskedAt, internet.asked.length);
      const outcome = await page.run(`async words => {
        const settle = promise => Promise.race([Promise.resolve(promise).then(value => ({ settled: true, value }), error => ({ settled: true, error: String(error?.message || error) })), new Promise(done => setTimeout(() => done({ settled: false }), 30000))]);
        const library = (await window.brightdeskFonts.call('getLibrary')).value;
        const wanted = library.families.find(item => item.status === 'download-required');
        const download = wanted ? settle(window.brightdeskFonts.call('download', wanted.id)) : Promise.resolve({ settled: true, value: 'none to download' });
        const update = settle(window.brightdesk.checkForUpdates());
        const box = document.getElementById('forms-description-input');
        box.value = box.value + ' ' + words;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        const [fontResult, updateResult] = await Promise.all([download, update]);
        const after = wanted && (await window.brightdeskFonts.call('getLibrary')).value.families.find(item => item.id === wanted.id);
        return { font: wanted?.family, fontId: wanted?.id, fontResult, statusAfter: after?.status, updateResult };
      }`, words.typedWhileFailing);
      if (!outcome.fontResult.settled || !outcome.updateResult.settled) throw new Error(`An optional action did not finish: ${JSON.stringify(outcome)}`);
      if (outcome.fontId && (!outcome.fontResult.value?.error || outcome.statusAfter !== 'download-required')) throw new Error(`The font download claimed to work offline or left something behind: ${JSON.stringify(outcome)}`);
      await until('the words typed meanwhile to be kept', async () => (await kept(page)).includes(words.typedWhileFailing), 15);
      report.fontTried = outcome.fontId;
      return `font "${outcome.font}" download ended with "${String(outcome.fontResult.value?.error?.message || '').slice(0, 120)}" and stayed not downloaded; update check answered ${JSON.stringify(outcome.updateResult.value || outcome.updateResult.error).slice(0, 160)}; the form description typed meanwhile was saved`;
    });

    await cases.check('OF-008', 'After reconnecting, without a restart, the optional action works again and nothing is repeated by itself', async () => {
      internet.connected = true;
      const before = internet.asked.length;
      await pause(10000);
      const unasked = internet.asked.slice(before).filter(target => !UPDATE_HOSTS.test(target));
      if (unasked.length) throw new Error(`Requests nobody asked for after reconnecting: ${JSON.stringify(unasked)}`);
      await page.run("() => window.brightdeskFonts.call('refreshCatalogue')");
      if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not reach the catalogue after reconnecting.');
      const text = await kept(page);
      if (![words.answerOne, words.answerTwo, words.typedWhileFailing, words.failedSave].every(word => text.includes(word))) throw new Error('The work changed after reconnecting.');
      return 'nothing was asked for in the 10 seconds after reconnecting (the failed font download was not repeated); asking for new fonts reached the catalogue again; the forms and responses were unchanged';
    });
    internet.connected = false;
    page.close();
    await cutPower(child);

    // ---------- Existing data: a fresh customer whose forms have only the fields of the first storage format ----------
    await cases.check('OF-012 existing data', 'Forms kept with only the first format\'s fields open offline and take new responses', async () => {
      ({ child, page } = await openProduct(program, earlierProfile, internet));
      await page.run(`(key, words) => {
        const at = '2026-01-05T09:00:00.000Z';
        localStorage.setItem(key, JSON.stringify([{
          id: 'earlier-form', title: words.title, description: '', createdAt: at, updatedAt: at,
          questions: [{ id: 'earlier-question', label: 'Earlier question', type: 'short-text', required: true }],
          responses: [{ id: 'earlier-response', answers: { 'earlier-question': words.answer }, submittedAt: at }]
        }]));
      }`, KEY, { title: words.earlier, answer: words.earlierAnswer });
      await pause(4000);
      page.close();
      await cutPower(child);
      ({ child, page } = await openProduct(program, earlierProfile, internet));
      await pickForm(page, words.earlier);
      await openTab(page, 'responses');
      await until('the earlier response on screen', () => page.run(`words => document.getElementById('forms-response-list').innerText.includes(words)`, words.earlierAnswer), 20);
      await page.click('Preview');
      await answerForm(page, { textId: 'earlier-question', text: words.laterAnswer });
      await until('the new response to be kept beside the earlier one', async () => {
        const text = await kept(page);
        return text.includes(words.earlierAnswer) && text.includes(words.laterAnswer);
      }, 15);
      page.close();
      await cutPower(child);
      return 'a form with only the fields of the first storage format (no font, theme, languages or settings) opened offline with its response, took a new response and kept both. Forms has one storage format, so there is no migration to run.';
    });
    page = null;
    child = null;

    // ---------- What went out ----------
    await cases.check('OF-010', 'No customer words, file names or folders were sent; only allowed places were asked for', async () => {
      const leaks = findWords(internet.carried, [M, profile, work, attachmentWords]);
      if (leaks.length) throw new Error(`Customer words in requests: ${JSON.stringify(leaks)}`);
      const places = [...new Set(internet.asked)];
      const outside = places.filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
      if (outside.length) throw new Error(`Places outside the allowlist: ${JSON.stringify(outside)}`);
      const earlyFont = internet.asked.slice(0, fontAskedAt).filter(target => target === FONT_HOST);
      if (earlyFont.length) throw new Error('The font catalogue was asked before the customer asked for a font.');
      return `${internet.carried.length} requests were inspected (start lines, headers and the start of each secure connection; the stand-in hangs up there, so nothing more could be sent); none carried the marker ${M}, the attachment's name or words, or the customer folders. Places asked for: ${places.join(', ') || 'none'}`;
    });

    cases.record('OF-012 migration', 'Not run', 'Forms keeps one storage format and has no migration code, so there is no earlier schema to move or interrupt.');
    report.notRun = [
      { id: 'OF-004 search', reason: 'Brightdesk Forms has no search.' },
      { id: 'OF-005 CSV writer interruption', reason: 'The temporary-file-then-move writer cannot be stopped half way from outside the installed program; "OF-004 Save and Open windows" checks that a whole file is written and no temporary file is left, and tests/response-export.test.js stops it half way from the source.' },
      { id: 'OF-007 language-resource download', reason: 'Brightdesk Forms offers no online language-resource download; its language packs are bundled.' },
      { id: 'OF-012 migration', reason: 'Forms has one storage format and no migration.' },
      { id: 'Dictation recognition', reason: 'No microphone on the test computers; synthetic sound gives no words, so recognition itself was not verified.' }
    ];
    if (process.platform !== 'darwin' && cases.results.some(item => item.id === 'OF-011 spelling' && item.result === 'Gap'))
      report.notRun.push({ id: 'OF-011 spelling', reason: 'Gap: no spelling dictionary comes with this build.' });
    if (process.platform === 'darwin' && cases.results.some(item => item.id === 'OF-011 spelling' && item.result === 'Not run'))
      report.notRun.push({ id: 'OF-011 spelling', reason: 'macOS uses its own spell checker, which this check cannot read.' });
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    cases.record('run', 'Fail', `${error.message}\nWindow: ${view}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }

  report.finishedAt = new Date().toISOString();
  report.cases = cases.results;
  report.addresses = [...new Set(internet.asked)];
  if (reportFile) {
    fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  }
  const failed = cases.failed();
  if (failed.length) throw new Error(`${failed.length} offline acceptance case(s) failed on ${label}: ${failed.map(item => item.id).join(', ')}`);
  const open = cases.results.filter(item => item.result !== 'Pass').map(item => `${item.id} (${item.result})`);
  console.log(`No offline acceptance case failed on ${label} (${report.platform}).${open.length ? ` Not passed and recorded as such: ${open.join(', ')}.` : ''}`);
}

module.exports = { answerSystemWindows, findWords, openProduct, readCsv, restoreSystemWindows, wordHtml };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );
