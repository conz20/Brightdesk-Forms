// Pictures in questions and behind a form. They stay on this computer, next to the forms.
window.BrightdeskFormsPictures = (() => {
  'use strict';

  const LARGEST = 1600;
  const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  // The window may only show pictures as data, so each one is read once and remembered.
  const known = new Map();
  const files = () => window.BrightdeskFormsFiles;

  // A large photo is made smaller, so forms stay quick. A moving picture is kept as it is.
  async function fitted(file) {
    if (!TYPES.includes(file.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF picture.');
    if (file.size > 40 * 1024 * 1024) throw new Error('Choose a picture of at most 40 MB.');
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error('This picture could not be read. It may be damaged.');
    }
    const { width, height } = bitmap;
    const scale = Math.min(1, LARGEST / Math.max(width, height));
    if (file.type === 'image/gif' || (scale === 1 && file.size < 2 * 1024 * 1024)) return file;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.round(width * scale), Math.round(height * scale)];
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.9));
    return new File([blob], file.name, { type });
  }
  async function keep(file) {
    const { id, name } = await files().keep(await fitted(file));
    return { id, name };
  }
  // Opens the window for choosing a picture. Answers null when nothing was chosen.
  function choose() {
    return new Promise((resolve, reject) => {
      const box = Object.assign(document.createElement('input'), {
        type: 'file',
        accept: TYPES.join(',')
      });
      box.addEventListener('cancel', () => resolve(null));
      box.addEventListener('change', () => (box.files[0] ? keep(box.files[0]).then(resolve, reject) : resolve(null)));
      box.click();
    });
  }

  async function read(id) {
    if (known.has(id)) return known.get(id);
    const file = await files().read(id);
    if (!file) return null;
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    known.set(id, url);
    return url;
  }
  const picturesOf = form => [...form.questions.map(question => question.picture), form.theme?.picture].filter(Boolean);
  // Reads every picture of a form ahead of time, so that paper and PDF have them at once.
  const ready = form => Promise.allSettled(picturesOf(form).map(({ id }) => read(id)));

  function image(picture, className = 'forms-picture') {
    const part = Object.assign(document.createElement('img'), {
      className,
      alt: picture.words || 'Picture'
    });
    const gone = () =>
      part.replaceWith(
        Object.assign(document.createElement('p'), {
          className: 'forms-wrong',
          textContent: `The picture ${picture.name} is no longer on this device.`
        })
      );
    if (known.has(picture.id)) part.src = known.get(picture.id);
    else read(picture.id).then(url => (url ? (part.src = url) : gone()), gone);
    return part;
  }

  return Object.freeze({ keep, choose, read, ready, image });
})();
