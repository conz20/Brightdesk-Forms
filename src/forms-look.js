// How a form looks, how long people have for it, and the ready-made forms to start from.
window.BrightdeskFormsLook = (() => {
  'use strict';

  const themes = window.BrightdeskFormsThemes;
  const pictures = window.BrightdeskFormsPictures;
  const { make, icon, dialog, menu, ask, showMessage } = window.BrightdeskFrame;
  let colours = null;
  let pane = null;
  let drawn = '';

  /* ---------- the colours of the open form ---------- */
  async function paint(form) {
    const theme = form?.theme;
    const mark = JSON.stringify([form?.id, theme]);
    if (mark === drawn) return;
    drawn = mark;
    if (!theme) {
      colours.replaceSync('');
      return;
    }
    const picture = theme.picture ? await pictures.read(theme.picture.id).catch(() => null) : null;
    // Another form may have been opened while the picture was read.
    if (drawn !== mark) return;
    const fill = themes.coloursOf(theme).accent;
    const rule = isDark => {
      const look = themes.coloursOf(theme, isDark);
      const shade = isDark ? 0.45 : 0;
      const back = picture ? `linear-gradient(rgba(0,0,0,${shade}),rgba(0,0,0,${shade})),url("${picture}")` : `url("${themes.pattern(look)}")`;
      // A photo stays still and fills the window. A pattern is as long as the form.
      const fit = picture ? 'background-size:cover;background-attachment:scroll' : 'background-size:100% 100%';
      return `html.bd-forms${isDark ? '.bd-dark' : ''} .forms-main{--bd-fill:${fill};--bd-accent2:${look.accent};--bd-tint:${look.back};background-color:${look.back};background-image:${back};${fit}}`;
    };
    colours.replaceSync(`@media screen{${rule(false)}${rule(true)}}`);
  }

  /* ---------- the pane for choosing a theme ---------- */
  const small = (look, className = 'forms-look-picture') => {
    const part = make('i', { className });
    part.style.backgroundColor = look.back;
    part.style.backgroundImage = `url("${themes.pattern(look)}")`;
    const line = make('b');
    line.style.backgroundColor = look.accent;
    part.append(make('span', {}, [line]));
    return part;
  };
  function drawPane(part, ui) {
    const form = ui.current();
    if (!form) return pane.hide();
    const theme = form.theme || { id: 'coral' };
    const isDark = document.documentElement.classList.contains('bd-dark');
    const set = patch =>
      ui.change((service, now) =>
        service.updateForm(now, {
          theme: { ...(now.theme || { id: 'coral' }), ...patch }
        })
      );
    const choices = themes.NAMES.map(([id, name]) => {
      const button = make('button', { type: 'button', className: 'forms-look' }, [small(themes.coloursOf({ id }, isDark)), name]);
      button.dataset.look = id;
      button.setAttribute('aria-pressed', String(theme.id === id && !theme.colour));
      button.addEventListener('click', () => set({ id, colour: '' }));
      return button;
    });
    const colour = make('input', {
      type: 'color',
      value: theme.colour || themes.coloursOf(theme).accent
    });
    colour.dataset.look = 'colour';
    colour.addEventListener('change', () => set({ colour: colour.value }));
    const button = (id, caption, action) => {
      const press = make('button', {
        type: 'button',
        className: 'secondary',
        text: caption
      });
      press.dataset.look = id;
      press.addEventListener('click', action);
      return press;
    };
    const add = async () => {
      try {
        const picture = await pictures.choose();
        if (picture) set({ picture });
      } catch (error) {
        showMessage(error.message);
      }
    };
    const behind = [button('picture', theme.picture ? 'Change picture…' : 'Choose a picture…', add)];
    if (theme.picture) behind.unshift(pictures.image(theme.picture, 'forms-look-behind'));
    if (theme.picture) behind.push(button('no-picture', 'Remove picture', () => set({ picture: null })));
    const at = part.contains(document.activeElement) ? document.activeElement.dataset.look : null;
    part.replaceChildren(
      make('div', { className: 'forms-looks' }, choices),
      make('label', {}, ['Your own colour', colour]),
      make('div', { className: 'forms-look-own' }, [make('span', { text: 'Picture behind the form' }), ...behind]),
      make('small', {
        text: 'Your own colour is made a little darker or lighter where that is needed to read the words.'
      })
    );
    if (at) part.querySelector(`[data-look="${at}"]`)?.focus();
  }
  let refresh = () => {};
  function setUp(host, ui) {
    colours = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, colours];
    pane = window.BrightdeskFrame.addPane(host);
    const part = make('div', { className: 'forms-look-pane' });
    pane.add('theme', part);
    refresh = () => {
      if (pane.isOpen('theme')) drawPane(part, ui);
    };
    // The pane also closes with its own cross, and then the Theme button has to let go.
    new MutationObserver(() => renderToolbar()).observe(part.closest('.bd-pane'), { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(refresh).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });
  }
  function toggle() {
    if (pane.isOpen('theme')) return pane.hide();
    pane.show('theme', 'Theme');
    refresh();
    (document.querySelector('.forms-look[aria-pressed="true"]') || document.querySelector('.forms-look')).focus();
  }

  /* ---------- the time for a form ---------- */
  function openTimeMenu(button, ui) {
    const now = ui.current().minutes || 0;
    const set = minutes => ui.change((service, form) => service.updateForm(form, { minutes }));
    const usual = [0, 5, 10, 15, 20, 30, 45, 60];
    const all = usual.includes(now) ? usual : [...usual, now].sort((one, two) => one - two);
    const words = minutes => (minutes ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : 'No time limit');
    const own = async () => {
      const text = await ask('Minutes for this form (1 to 240)', now ? String(now) : '', { action: 'Set' });
      if (text?.trim() && !set(text.trim())) showMessage('A time limit has between 1 and 240 minutes.');
    };
    menu(button, 'Time limit', [
      ...all.map(minutes => ({
        caption: words(minutes),
        current: minutes === now,
        pick: () => set(minutes)
      })),
      { caption: 'Another time…', pick: () => void own() }
    ]);
  }

  /* ---------- a new form, blank or ready-made ---------- */
  function newForm(ui, done) {
    const templates = window.BrightdeskFormsTemplates;
    const isDark = document.documentElement.classList.contains('bd-dark');
    let chosen = null;
    let isOwnName = false;
    const name = make('input', {
      type: 'text',
      maxLength: 120,
      placeholder: 'Name of the form'
    });
    name.addEventListener('input', () => {
      isOwnName = name.value.trim() !== '';
    });
    const cards = [{ id: null, name: 'Blank form', about: 'Start with an empty sheet' }, ...templates.LIST].map(item => {
      const drawing = item.id
        ? Object.assign(window.BrightdeskTemplateGallery.small(item.id), { className: 'forms-look-picture' })
        : make('i', { className: 'forms-look-picture is-blank' }, [icon('plus', 26)]);
      const button = make('button', { type: 'button', className: 'forms-template' }, [
        drawing,
        make('b', { text: item.name }),
        make('small', { text: item.about })
      ]);
      button.setAttribute('aria-pressed', String(item.id === chosen));
      button.addEventListener('click', () => {
        chosen = item.id;
        cards.forEach(card => card.setAttribute('aria-pressed', String(card === button)));
        if (!isOwnName) name.value = item.id ? item.name : '';
      });
      button.addEventListener('dblclick', () => (name.value.trim() ? button.form.requestSubmit() : name.focus()));
      return button;
    });
    const fromWord = make('button', { type: 'button', className: 'forms-template' }, [
      make('i', { className: 'forms-look-picture is-blank' }, [icon('page', 26)]),
      make('b', { text: 'From a Word file…' }),
      make('small', { text: 'Finds the questions and their choices' })
    ]);
    fromWord.addEventListener('click', () => {
      box.close();
      void window.BrightdeskFormsOptions.fromWord(ui, done);
    });
    const box = dialog({
      title: 'New form',
      content: [make('label', {}, ['Name', name]), make('div', { className: 'forms-templates' }, [cards[0], fromWord, ...cards.slice(1)])],
      action: 'Create',
      onAction: () => {
        const title = name.value.trim();
        if (!title) {
          name.focus();
          return 'Give the form a name.';
        }
        const service = window.BrightdeskFormsService;
        ui.add(chosen ? templates.build(service, chosen, { title }) : service.createForm({ title }));
        done();
        return undefined;
      }
    });
    box.classList.add('forms-new-dialog');
    name.focus();
  }

  return Object.freeze({
    setUp,
    paint,
    refresh: () => refresh(),
    toggle,
    isOpen: () => pane?.isOpen('theme') === true,
    openTimeMenu,
    newForm
  });
})();
