import { readText, safeLink, fanficTitle, extraTitle, wordCount } from './formats.js';

const $ = id => document.getElementById(id);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const bookFields = { title:'Title', author:'Author', genre:'Genre', words:'Word count', chapters:'Chapters' };
const ficFields = { title:'Title', author:'Author', fandom:'Fandom', characters:'Characters', ship:'Ship', tags:'Tags', rating:'Rating', warnings:'Archive warnings', words:'Word count', chapters:'Chapters', link:'Original link' };
const filtersByArea = { books:['author','genre'], fics:['fandom','characters','ship','tags','rating','warnings'] };
const icons = {
  shelf:'<rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8" y="4" width="4" height="16" rx="1"/><path d="m14 5 4-1 4 15-4 1z"/>',
  book:'<path d="M12 6v14m0-14C9 4 6 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 1Z"/>',
  pen:'<path d="m4 20 2-6L17 3l4 4-11 11-6 2Zm11-15 4 4M6 14l4 4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  filter:'<path d="M4 7h16M7 12h10m-7 5h4"/><circle cx="8" cy="7" r="2" fill="var(--surface)"/><circle cx="14" cy="12" r="2" fill="var(--surface)"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h2m-2 7h2m-2 7h2"/>',
  vertical:'<rect x="7" y="3" width="10" height="8" rx="1"/><rect x="7" y="13" width="10" height="8" rx="1"/>',
  horizontal:'<rect x="3" y="6" width="8" height="12" rx="1"/><rect x="13" y="6" width="8" height="12" rx="1"/>',
  covers:'<rect x="7" y="4" width="10" height="16" rx="1"/><path d="M4 6H2v12h2m16-12h2v12h-2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  back:'<path d="M19 12H5m0 0 7-7m-7 7 7 7"/>',
  previous:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',
  jump:'<path d="M6 4h10v16l-5-4-5 4zm13 4h3m-2-2 2 2-2 2"/>',
  play:'<path d="m9 5 11 7-11 7z"/>',
  theme:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path d="M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z"/>',
  ascending:'<path d="M6 20V4M2.5 7.5 6 4l3.5 3.5M12 7h4m-4 5h7m-7 5h10"/>',
  descending:'<path d="M6 4v16m-3.5-3.5L6 20l3.5-3.5M12 7h4m-4 5h7m-7 5h10"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
  check:'<path d="m5 12 5 5L19 7"/>'
};
function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  return template.content.firstElementChild;
}
function iconButton(button,name,label) {
  button.classList.add('icon-button');
  button.title = label;
  button.setAttribute('aria-label',label);
  button.replaceChildren(icon(name));
  return button;
}
for (const [id,name,label] of [['filter','filter','Filters'],['back','back','Library'],['prev','previous','Previous'],['next','next','Next'],['mark','bookmark','Bookmark position'],['goMark','jump','Go to bookmark'],['smaller','minus','Decrease size'],['larger','plus','Increase size']]) {
  iconButton($(id),name,label);
}
$('searchIcon').append(icon('search'));
$('themeIcon').append(icon('theme'));
$('libraryThemeIcon').append(icon('theme'));
document.querySelector('[data-area=books]').prepend(icon('book'));
document.querySelector('[data-area=fics]').prepend(icon('pen'));
iconButton($('import'),'plus','Import file');
iconButton($('readerSearch'),'search','Search in text');
iconButton($('referenceClose'),'close','Close reference');
iconButton($('remove'),'trash','Remove work');
iconButton($('cancel'),'close','Cancel');
iconButton($('edit').querySelector('button[type=submit]'),'check','Save');
for (const [mode,label] of [['vertical','Vertical scrolling'],['horizontal','Horizontal paging']]) {
  iconButton($(mode),mode,label).onclick = () => changeMode(mode);
}
const db = new Promise((resolve,reject) => {
  const request = indexedDB.open('estante-v1', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('works', {keyPath:'id'});
    request.result.createObjectStore('files');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function transact(stores, mode, action) {
  const connection = await db;
  return new Promise((resolve,reject) => {
    const transaction = connection.transaction(stores, mode);
    const request = action(transaction);
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
const save = (work,keys) => transact(['works','files'],'readwrite', tx => {
  const file = tx.objectStore('files').getKey(work.id);
  file.onsuccess = () => {
    if (file.result === undefined) return;
    const store = tx.objectStore('works');
    const current = store.get(work.id);
    current.onsuccess = () => {
      if (current.result) store.put({...current.result,...Object.fromEntries(keys.map(key => [key,work[key]]))});
    };
  };
});
async function loadLibrary() {
  const available = [];
  await transact(['works','files'],'readwrite', tx => {
    const files = tx.objectStore('files').getAllKeys();
    files.onsuccess = () => {
      const ids = new Set(files.result);
      const records = tx.objectStore('works').openCursor();
      records.onsuccess = () => {
        const record = records.result;
        if (!record) return;
        if (ids.has(record.primaryKey)) {
          const work = record.value;
          if (work.area === 'fics' && !work.titleEdited) {
            const title = fanficTitle(work.title,work.author,work.fandom);
            if (title && title !== work.title) {
              work.title = title;
              record.update(work);
            }
          }
          available.push(work);
        } else record.delete();
        record.continue();
      };
    };
  });
  return available.reverse();
}
let works = [];
let area = localStorage.getItem('area') === 'fics' ? 'fics' : 'books';
let active = null;
let editing = null;
let noticeTimer;
const criteria = {books:{},fics:{}};
const normalize = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const values = (work,key) => String(work[key] || '').split(/\s*•\s*/).map(value => value.trim()).filter(Boolean);
const views = {grid:'Grid',list:'List',covers:'Covers'};
const defaultDirections = {title:'asc',added:'desc',edited:'desc',progress:'desc'};
const titleOrder = new Intl.Collator('en',{sensitivity:'base',numeric:true});
const additionDate = new Intl.DateTimeFormat('en',{dateStyle:'short'});
let sort = 'title';
let sortDirection = 'asc';
function setSort(key,direction) {
  sort = Object.hasOwn(defaultDirections,key) ? key : 'title';
  sortDirection = direction === 'asc' || direction === 'desc' ? direction : defaultDirections[sort];
  localStorage.setItem('sort-' + area,sort);
  localStorage.setItem('sort-direction-' + area,sortDirection);
  $('sort').value = sort;
  const ascending = sortDirection === 'asc';
  const order = sort === 'title' ? (ascending ? 'A a Z' : 'Z a A')
    : sort === 'progress' ? (ascending ? 'least read first' : 'most read first')
    : (ascending ? 'oldest first' : 'newest first');
  iconButton($('sortDirection'),ascending ? 'ascending' : 'descending',`Reverse order (atual: ${order})`);
  render();
}
function compareWorks(left,right) {
  const direction = sortDirection === 'asc' ? 1 : -1;
  const byTitle = titleOrder.compare(left.title,right.title) || left.id.localeCompare(right.id);
  if (sort === 'title') return byTitle*direction;
  const field = {added:'addedAt',edited:'editedAt',progress:'progress'}[sort];
  const difference = (Number(left[field]) || 0)-(Number(right[field]) || 0);
  return (difference || byTitle)*direction;
}
$('sort').onchange = () => setSort($('sort').value);
$('sortDirection').onclick = () => setSort(sort,sortDirection === 'asc' ? 'desc' : 'asc');
let view = 'grid';
const viewButtons = Object.entries(views).map(([name,label]) => {
  const button = iconButton(make('button'),name,label);
  button.onclick = () => setView(name);
  $('views').append(button);
  return [name,button];
});
function setView(name) {
  view = Object.hasOwn(views,name) ? name : 'grid';
  localStorage.setItem('view-' + area,view);
  for (const [key,button] of viewButtons) button.setAttribute('aria-pressed',key === view);
  render();
}

function renderFilters() {
  const fields = area === 'books' ? bookFields : ficFields;
  const shelf = works.filter(work => work.area === area);
  const panel = $('filters');
  panel.replaceChildren();
  const columns = make('div',null,'filter-columns');
  for (const key of filtersByArea[area]) {
    const options = [...new Set(shelf.flatMap(work => values(work,key)))].sort((a,b) => a.localeCompare(b,'en'));
    const selected = criteria[area][key] || [];
    if (!options.length && !selected.length) continue;
    const group = make('section',null,'filter-group');
    const label = make('label',fields[key]);
    const input = make('input');
    input.id = 'facet-' + key;
    label.htmlFor = input.id;
    input.placeholder = 'Search and select';
    input.setAttribute('list',input.id+'-options');
    input.autocomplete = 'off';
    const suggestions = make('datalist');
    suggestions.id = input.id + '-options';
    suggestions.append(...options.filter(option => !selected.some(rule => rule.value === option)).map(option => new Option(option,option)));
    const mode = make('select');
    mode.setAttribute('aria-label','Rule for ' + fields[key]);
    mode.append(new Option('Include','include'),new Option('Exclude','exclude'));
    const add = iconButton(make('button'),'plus','Add filter for ' + fields[key]);
    function addFilter() {
      const value = options.find(option => normalize(option) === normalize(input.value.trim()));
      if (!value) { input.reportValidity(); return; }
      criteria[area][key] = [...selected.filter(rule => rule.value !== value),{value,mode:mode.value}];
      renderFilters();
      render();
      $(input.id)?.focus();
    }
    input.oninput = () => input.setCustomValidity(input.value.trim() && options.some(option => normalize(option) === normalize(input.value.trim())) ? '' : 'Select a value from the library.');
    input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); input.oninput(); addFilter(); } };
    add.onclick = () => { input.oninput(); addFilter(); };
    const row = make('div',null,'filter-inputs');
    row.append(input,suggestions,mode,add);
    group.append(label,row);
    const chips = make('div',null,'chips');
    for (const rule of selected) {
      const button = make('button',(rule.mode === 'exclude' ? 'Exclude ' : 'Include ') + rule.value,'chip');
      button.append(icon('close'));
      button.title = 'Remove filter';
      button.onclick = () => {
        criteria[area][key] = selected.filter(item => item !== rule);
        renderFilters();
        render();
        $(input.id)?.focus();
      };
      chips.append(button);
    }
    group.append(chips);
    columns.append(group);
  }
  if (!columns.childElementCount) panel.append(make('p','Filters appear when your library contains matching metadata.'));
  else panel.append(columns);
}

function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => $('notice').hidden = true, 4800);
}

const themeNames = {light:'Light',sepia:'Sepia',neon:'Neon',dark:'Dark'};
const themeIcon = value => icon(value === 'neon' || value === 'dark' ? 'moon' : 'theme');
const themeMenus = [];
for (const id of ['theme','readerTheme']) {
  const select = $(id);
  if (!HTMLElement.prototype.showPopover) continue;
  const trigger = make('button',null,'icon-button theme-trigger');
  trigger.type = 'button';
  const menu = make('div',null,'theme-options');
  menu.id = id + '-choices';
  menu.setAttribute('popover','auto');
  trigger.setAttribute('aria-controls',menu.id);
  trigger.setAttribute('aria-expanded','false');
  for (const [value,label] of Object.entries(themeNames)) {
    const button = make('button',null,'icon-button');
    button.type = 'button';
    button.dataset.value = value;
    button.setAttribute('aria-label',label);
    button.title = label;
    button.append(themeIcon(value));
    button.onclick = () => { theme(value); menu.hidePopover(); trigger.focus(); };
    menu.append(button);
  }
  trigger.onclick = () => {
    if (menu.matches(':popover-open')) { menu.hidePopover(); return; }
    const box = trigger.getBoundingClientRect();
    menu.style.top = box.bottom + 6 + 'px';
    menu.style.left = Math.max(4,Math.min(innerWidth-54,box.right-49)) + 'px';
    menu.showPopover();
    menu.querySelector('[aria-pressed=true]')?.focus();
  };
  menu.addEventListener('toggle',event => trigger.setAttribute('aria-expanded',event.newState === 'open'));
  select.closest('label').replaceWith(trigger,menu);
  themeMenus.push({trigger,menu});
}
function theme(value) {
  if (!['light','sepia','dark','neon'].includes(value)) value = 'light';
  document.documentElement.dataset.theme = value;
  $('brandLogo').src = 'assets/logo-' + (value === 'neon' ? 'dark' : value) + '.svg';
  for (const id of ['theme','readerTheme']) if ($(id)) $(id).value = value;
  for (const {trigger,menu} of themeMenus) {
    trigger.dataset.value = value;
    trigger.setAttribute('aria-label','Theme: ' + themeNames[value]);
    trigger.title = 'Theme: ' + themeNames[value];
    trigger.replaceChildren(themeIcon(value));
    for (const button of menu.children) button.setAttribute('aria-pressed',button.dataset.value === value);
  }
  localStorage.setItem('theme', value);
}
for (const id of ['theme','readerTheme']) if ($(id)) $(id).onchange = event => theme(event.target.value);
theme(localStorage.getItem('theme') || 'light');

function pickArea(value) {
  area = value;
  document.querySelector('.tabs').dataset.active = area;
  localStorage.setItem('area', area);
  document.querySelectorAll('[data-area]').forEach(button => button.setAttribute('aria-pressed', button.dataset.area === area));
  $('files').accept = area === 'books' ? '.pdf,.epub,.docx' : '.pdf,.epub,.docx,.html,.htm';
  $('search').value = '';
  $('areaTitle').textContent = area === 'books' ? 'Books' : 'Fanfics';
  setSort(localStorage.getItem('sort-' + area),localStorage.getItem('sort-direction-' + area));
  setView(localStorage.getItem('view-' + area));
  renderFilters();
}
document.querySelectorAll('[data-area]').forEach(button => button.onclick = () => pickArea(button.dataset.area));
$('search').oninput = render;
$('filter').onclick = () => {
  $('filters').hidden = !$('filters').hidden;
  $('filter').setAttribute('aria-expanded', !$('filters').hidden);
  if (!$('filters').hidden) renderFilters();
};
$('import').onclick = () => $('files').click();

function render() {
  const shelf = works.filter(work => work.area === area);
  const recent = shelf.filter(work => work.opened).sort((a,b) => b.opened - a.opened)[0];
  $('resume').hidden = !recent;
  if (recent) {
    const heading = make('div');
    heading.append(make('h2','Continue reading'), make('p',recent.title));
    const button = iconButton(make('button'),'play','Resume');
    button.onclick = () => open(recent);
    $('resume').replaceChildren(heading,button);
  }
  const query = normalize($('search').value.trim());
  const found = shelf.filter(work => normalize([work.title,work.author,...(area === 'fics' ? [work.fandom,work.characters,work.ship,work.tags] : [work.genre])].filter(Boolean).join(' ')).includes(query)
    && Object.entries(criteria[area]).every(([key,rules]) => {
      const present = new Set(values(work,key));
      return rules.every(rule => present.has(rule.value) === (rule.mode === 'include'));
    })).sort(compareWorks);
  const filterCount = Object.values(criteria[area]).flat().length;
  $('filter').classList.toggle('has-filters',filterCount > 0);
  $('filter').setAttribute('aria-label',filterCount ? `Filters (${filterCount} actives)` : 'Filters');
  $('count').textContent = found.length === 1 ? '1 work' : found.length + ' works';
  $('additionNote').hidden = sort !== 'added' || !found.some(work => !work.addedAt);
  $('items').className = found.length ? view : '';
  if (!found.length) {
    const empty = make('div',null,'empty');
    const symbol = make('span');
    symbol.append(icon('shelf'));
    empty.append(symbol,make('h2',shelf.length ? 'No results' : 'Your shelf starts here'),
      make('p',shelf.length ? 'Try adjusting the search or filters.' : area === 'books' ? 'Import a PDF, EPUB, or DOCX book.' : 'Import fanfiction in PDF, EPUB, DOCX, or AO3 HTML.'));
    $('items').replaceChildren(empty);
    return;
  }
  $('items').replaceChildren(...found.map(work => {
    const card = make('article',null,'book');
    const cover = make('div',null,'cover');
    cover.setAttribute('aria-hidden','true');
    cover.dataset.format = work.format;
    if (work.cover) {
      const image = make('img');
      image.src = work.cover;
      image.alt = '';
      image.loading = 'lazy';
      cover.append(image,make('span',work.format.toUpperCase(),'cover-format'));
    } else cover.append(make('span',work.format.toUpperCase(),'format-label'),make('strong',work.title));
    const openCard = make('button',null,'open-card');
    openCard.type = 'button';
    openCard.setAttribute('aria-label','Read ' + work.title);
    openCard.onclick = () => open(work);
    const info = make('div',null,'info');
    info.append(make('strong',work.title),make('p',[work.author, work.area === 'books' ? work.genre : work.fandom].filter(Boolean).join(' · ')));
    if (sort === 'added') info.append(make('p',work.addedAt
      ? `Added on ${additionDate.format(work.addedAt)}`
      : 'Date added unknown'));
    const progress = make('progress',null,'book-progress');
    setProgress(progress,work.progress);
    const button = iconButton(make('button'),'info','Details');
    button.onclick = () => edit(work);
    info.append(button);
    card.append(openCard,progress,cover,info);
    return card;
  }));
}
function setProgress(bar,value) {
  const percentage = Math.min(100,Math.max(0,Number(value) || 0));
  bar.max = 100;
  bar.value = percentage;
  bar.setAttribute('aria-label',`Reading progress, ${Math.round(percentage)}%`);
  bar.title = `${Math.round(percentage)}% read`;
}

const statsKeys = ['words','chapters','statsVersion'];
function storeStats(work,metadata) {
  if (metadata.words != null) work.words = metadata.words;
  if (metadata.chapters != null) work.chapters = metadata.chapters;
  work.statsVersion = 2;
  return save({...work},statsKeys);
}
const needsStats = work => !work.statsVersion || (work.statsVersion < 2 && work.area === 'fics' && ['html','epub'].includes(work.format));
async function textMetadata(file,format,area) {
  const parsed = await readText(file,format,area);
  parsed.urls.forEach(url => URL.revokeObjectURL(url));
  return parsed.metadata;
}

const getFormat = name => name.toLowerCase().split('.').pop().replace(/^htm$/, 'html');
$('files').onchange = async () => {
  const picked = [...$('files').files];
  const destination = area;
  $('files').value = '';
  let imported = 0;
  const failures = [];
  for (const file of picked) {
    const format = getFormat(file.name);
    if (!['pdf','epub','docx',...(destination === 'fics' ? ['html'] : [])].includes(format)) {
      failures.push(file.name);
      continue;
    }
    try {
      const metadata = format === 'pdf' ? await pdfMetadata(file).catch(() => ({})) : await textMetadata(file,format,destination);
      const fallback = file.name.replace(/\.[^.]+$/, '');
      const title = destination === 'fics' ? fanficTitle(metadata.title || fallback,metadata.author,metadata.fandom) : metadata.title || fallback;
      const work = { ...metadata, id:crypto.randomUUID(), area:destination, format, title, addedAt:Date.now(), statsVersion:format === 'pdf' ? undefined : 2, characterMetadata:destination === 'fics' };
      await transact(['works','files'],'readwrite', tx => {
        tx.objectStore('files').put(file,work.id);
        tx.objectStore('works').put(work);
      });
      works.unshift(work);
      imported++;
    } catch { failures.push(file.name); }
  }
  render();
  if (!$('filters').hidden) renderFilters();
  if (picked.length) notify([imported ? `${imported} file(s) imported.` : '', failures.length ? 'Failed to import: ' + failures.join(', ') : ''].filter(Boolean).join(' '));
};

function edit(work) {
  editing = work;
  const fields = work.area === 'books' ? bookFields : ficFields;
  $('fields').replaceChildren(...Object.entries(fields).map(([key,label]) => {
    const row = make('div',null,'field');
    if (key === 'title' || (key === 'genre' && work.area === 'books')) {
      const field = make('label',label);
      const input = make('input');
      input.name = key;
      input.value = work[key] || '';
      input.required = key === 'title';
      field.append(input);
      row.append(field);
    } else {
      row.append(make('span',label,'field-label'));
      if (['tags','fandom','characters','ship','warnings','rating'].includes(key) && values(work,key).length) {
        const chips = make('ul',null,'chips metadata-chips');
        chips.append(...values(work,key).map(value => make('li',value,'chip')));
        row.append(chips);
        if (key === 'tags') row.classList.add('field-wide');
      } else if (key !== 'link' || !safeLink(work.link)) {
        const display = make('p',key === 'link' ? '—' : work[key] || '—');
        display.dataset.field = key;
        row.append(display);
      }
    }
    if (key === 'link' && safeLink(work.link)) {
      const link = make('a','Open original work');
      link.href = safeLink(work.link);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
    }
    return row;
  }));
  const cover = make('div',null,'field field-wide cover-field');
  const label = make('label','Cover image');
  const upload = make('input');
  upload.name = 'cover';
  upload.type = 'file';
  upload.accept = '.jpg,.jpeg,.png,.webp,.gif,.avif';
  label.append(upload);
  cover.append(label);
  if (work.cover) {
    const image = make('img');
    image.src = work.cover;
    image.alt = 'Current cover';
    const remove = make('label',null,'remove-cover');
    const checkbox = make('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'removeCover';
    remove.append(checkbox,'Remove current cover');
    cover.prepend(image);
    cover.append(remove);
  }
  $('fields').append(cover);
  $('details').showModal();
  if (needsStats(work)) refreshStats(work).catch(() => {});
}
async function refreshStats(work) {
  const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
  if (!file) return;
  let metadata;
  if (work.format === 'pdf') {
    const task = await loadPDF(file);
    try {
      const pdf = await task.promise;
      const chapters = await scanPDFChapters(pdf);
      metadata = await pdfStatistics(pdf,chapters);
    } finally { await task.destroy(); }
  } else metadata = await textMetadata(file,work.format,work.area);
  await storeStats(work,metadata);
  if (editing !== work || !$('details').open) return;
  for (const key of ['words','chapters']) {
    const field = $('fields').querySelector('[data-field="' + key + '"]');
    if (field) field.textContent = work[key] ?? '—';
  }
}
async function coverImage(file) {
  if (file.size > 20_000_000 || !/\.(?:jpe?g|png|webp|gif|avif)$/i.test(file.name)) throw Error('Choose a JPG, PNG, WebP, GIF or AVIF image of up to 20 MB.');
  const image = await createImageBitmap(file).catch(() => { throw Error('Could not open the cover image.'); });
  try {
    const scale = Math.min(1,900/Math.max(image.width,image.height));
    const canvas = make('canvas');
    canvas.width = Math.max(1,Math.round(image.width*scale));
    canvas.height = Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/webp',.86);
  } finally { image.close(); }
}
$('cancel').onclick = () => $('details').close();
$('edit').onsubmit = async event => {
  event.preventDefault();
  const work = editing;
  const fields = new FormData($('edit'));
  const updated = {...work,title:fields.get('title').trim()};
  if (updated.title !== work.title) updated.titleEdited = true;
  if (work.area === 'books') updated.genre = fields.get('genre').trim();
  if (!updated.title) return notify('Enter a title.');
  const submit = $('edit').querySelector('button[type=submit]');
  submit.disabled = true;
  try {
    if (fields.get('cover')?.name) updated.cover = await coverImage(fields.get('cover'));
    else if (fields.has('removeCover')) delete updated.cover;
    if (updated.title !== work.title || (updated.genre || '') !== (work.genre || '') || updated.cover !== work.cover) updated.editedAt = Date.now();
    await save(updated,['title','titleEdited','genre','cover','editedAt']);
    works = works.map(item => item.id === work.id ? updated : item);
    if (editing === work) $('details').close();
    if (!$('filters').hidden) renderFilters();
    render();
  } catch (error) { notify(error.message || 'Could not update work details.'); }
  finally { submit.disabled = false; }
};
$('remove').onclick = async () => {
  const work = editing;
  if (!confirm(`Remove “${work.title}” from Estante?`)) return;
  try {
    await transact(['works','files'],'readwrite',tx => {
      tx.objectStore('works').delete(work.id);
      tx.objectStore('files').delete(work.id);
    });
    works = works.filter(item => item.id !== work.id);
    $('details').close();
    if (!$('filters').hidden) renderFilters();
    render();
  } catch { notify('Could not remove the work.'); }
};

const reading = $('reading');
let readerFont = localStorage.getItem('reader-font') === 'sans' ? 'sans' : 'serif';
let readerEmphasis = localStorage.getItem('reader-emphasis') === 'on';
function updateTypography() {
  const font = $('readerFont');
  const emphasis = $('readerEmphasis');
  font.hidden = emphasis.hidden = active?.work.format === 'pdf';
  font.dataset.font = readerFont;
  const label = readerFont === 'sans' ? 'Sans-serif typeface. Switch to serif.' : 'Serif typeface. Switch to sans-serif.';
  font.setAttribute('aria-label',label);
  font.title = label;
  emphasis.setAttribute('aria-pressed',readerEmphasis);
}
function changeTypography(change) {
  if (!active || active.loading || active.pdf) return;
  const offset = fraction();
  change();
  updateTypography();
  paint(offset,active.work.textAnchor,active.work.textComplete);
  persist();
}
$('readerFont').onclick = () => changeTypography(() => {
  readerFont = readerFont === 'sans' ? 'serif' : 'sans';
  localStorage.setItem('reader-font',readerFont);
});
$('readerEmphasis').onclick = () => changeTypography(() => {
  readerEmphasis = !readerEmphasis;
  localStorage.setItem('reader-emphasis',readerEmphasis ? 'on' : 'off');
});
function emphasizeWords(page) {
  const walker = document.createTreeWalker(page,NodeFilter.SHOW_TEXT,{
    acceptNode: node => node.parentElement?.closest('pre,code,kbd,samp,sup,svg')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const source = node.textContent;
    const words = [...source.matchAll(/[\p{L}\p{M}]{2,}/gu)];
    if (!words.length) continue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const word of words) {
      const letters = word[0].match(/\p{L}\p{M}*/gu) || [];
      if (letters.length < 2) continue;
      const prefix = letters.slice(0,Math.min(4,Math.ceil(letters.length*.45))).join('');
      fragment.append(source.slice(cursor,word.index),make('b',prefix,'word-prefix'));
      cursor = word.index+prefix.length;
    }
    fragment.append(source.slice(cursor));
    node.replaceWith(fragment);
  }
}
let persistTimer;
let resizeTimer;
let pdfLibrary;
async function loadPDF(file) {
  pdfLibrary ||= import('./vendor/pdf.min.mjs');
  const library = await pdfLibrary;
  library.GlobalWorkerOptions.workerSrc ||= new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
  return library.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
}
async function pdfMetadata(file) {
  const task = await loadPDF(file);
  try {
    const pdf = await task.promise;
    const {info} = await pdf.getMetadata();
    return {title:info.Title?.trim(),author:info.Author?.trim()};
  } finally { await task.destroy(); }
}
const isPaged = () => active?.work.mode === 'horizontal';
const count = () => active.pdf ? active.pdf.numPages : active.chapters.length;
const fraction = () => active.pdf ? 0 : isPaged()
  ? active.leaf / Math.max(1, active.leaves - 1)
  : reading.scrollTop / Math.max(1, reading.scrollHeight - reading.clientHeight);
const clamp = (value,min,max) => Math.min(max, Math.max(min,value));

async function open(work) {
  if (active) return;
  const session = {work,index:work.index || 0,urls:[],loading:true};
  active = session;
  work.mode ||= 'vertical';
  updateMode();
  updateTypography();
  $('mark').setAttribute('aria-pressed','false');
  setProgress($('readerProgress'),0);
  $('readingTitle').textContent = work.title;
  $('readingTitle').title = work.title;
  $('chapterTools').hidden = true;
  $('jump').replaceChildren();
  $('jumpLabel').textContent = '';
  $('jump').setAttribute('aria-label', work.format === 'pdf' ? 'PDF page' : 'Chapter');
  $('library').hidden = true;
  $('reader').hidden = false;
  $('goMark').hidden = !work.marker;
  document.body.classList.add('reading');
  const spinner = make('div',null,'reader-loading');
  spinner.setAttribute('role','status');
  spinner.setAttribute('aria-label','Loading work');
  reading.replaceChildren(spinner);
  try {
    const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
    if (!file) {
      works = await loadLibrary();
      if (active === session) {
        closeReader();
        notify('This file has been removed from Estante.');
      } else if (!active) render();
      return;
    }
    if (work.format === 'pdf') {
      session.pdfTask = await loadPDF(file);
      session.pdf = await session.pdfTask.promise;
      const first = await session.pdf.getPage(1);
      session.ratio = first.getViewport({scale:1}).height / first.getViewport({scale:1}).width;
    } else Object.assign(session,await readText(file,work.format,work.area));
    if (active !== session) {
      session.urls.forEach(url => URL.revokeObjectURL(url));
      await session.pdfTask?.destroy();
      return;
    }
    session.loading = false;
    let offset = work.fraction || 0;
    if (session.chapters) {
      let total = 0;
      let number = 0;
      for (const chapter of session.chapters) {
        chapter.startWords = total;
        total += chapter.words || 0;
        if (!chapter.extra) chapter.number = ++number;
      }
      session.totalWords = total;
      session.chapterCount = number;
      const first = Math.max(0,session.chapters.findIndex(chapter => !chapter.extra));
      const saved = work.chapterTitle
        ? session.chapters[session.index]?.title === work.chapterTitle ? session.index : session.chapters.findIndex(chapter => chapter.title === work.chapterTitle)
        : -1;
      if (saved >= 0) session.index = saved;
      else if (!work.opened) session.index = first;
      else if (work.format === 'docx') {
        const legacy = session.chapters.findIndex(chapter => !chapter.extra && chapter.legacyIndex === session.index);
        session.index = legacy < 0 ? first : legacy;
        if (first > 0 && session.index === first) offset = 0;
      }
      if (work.marker && !work.marker.chapterTitle && work.format === 'docx') {
        const index = session.chapters.findIndex(chapter => !chapter.extra && chapter.legacyIndex === work.marker.index);
        if (index >= 0) work.marker = {...work.marker,index,chapterTitle:session.chapters[index].title};
      }
      if (needsStats(work)) storeStats(work,session.metadata).catch(() => {});
    }
    session.index = clamp(session.index,0,count()-1);
    work.opened = Date.now();
    $('jump').replaceChildren(...Array.from({length:count()},(_,i) => new Option(session.pdf ? `Page ${i+1}` : session.chapters[i].title,i)));
    const savedAnchor = session.chapters?.[session.index]?.title === work.chapterTitle ? work.textAnchor : undefined;
    paint(offset,savedAnchor,work.textComplete);
    persist();
    if (session.pdf) loadPDFChapters(session).catch(() => {});
  } catch {
    if (active === session) {
      closeReader();
      notify('Could not open this file.');
    }
  }
}

async function scanPDFChapters(pdf, current = () => true) {
  const chapters = [];
  async function visit(entries) {
    for (const item of entries) {
      if (!current()) return;
      try {
        const destination = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
        const reference = destination?.[0];
        const page = Number.isInteger(reference) ? reference : reference && await pdf.getPageIndex(reference);
        if (Number.isInteger(page) && page >= 0 && page < pdf.numPages && item.title?.trim()) {
          chapters.push({page,title:item.title.trim()});
        }
      } catch {}
      if (item.items?.length) await visit(item.items);
    }
  }
  await visit(await pdf.getOutline() || []);
  if (!chapters.length) {
    const detected = new Map();
    const tagged = [];
    for (let index = 0; index < pdf.numPages && current(); index++) {
      const page = await pdf.getPage(index+1);
      try {
        const tree = await page.getStructTree();
        const {items} = await page.getTextContent({includeMarkedContent: Boolean(tree)});
        const {headings, candidates} = pdfPageHeadings(items, tree);
        tagged.push(...headings.map(title => ({page:index,title})));
        for (const {number,title} of candidates) {
          if (!detected.has(number)) detected.set(number,{page:index,title});
        }
      } catch {
        // A page with inaccessible text does not prevent scanning later pages.
      }
    }
    if (tagged.length > 1 || (tagged.length && detected.size <= 1)) chapters.push(...tagged);
    else if (detected.size > 1) chapters.push(...detected.values());
  }
  return chapters.sort((a,b) => a.page-b.page);
}
async function pdfStatistics(pdf,chapters,current = () => true) {
  const story = chapters.filter(chapter => !extraTitle(chapter.title));
  if (!story.length) return {};
  const first = story[0].page;
  const end = chapters.find(chapter => chapter.page > story.at(-1).page && extraTitle(chapter.title))?.page ?? pdf.numPages;
  let words = 0;
  let found = false;
  let countText = false;
  for (let index = first; index <= Math.min(end,pdf.numPages-1) && current(); index++) {
    const page = await pdf.getPage(index+1);
    const {items} = await page.getTextContent();
    const starts = new Set(chapters.filter(chapter => chapter.page === index).map(chapter => normalize(chapter.title)));
    if (!countText && index > first && index < end && !starts.size && !found) countText = true;
    let line = '';
    function countLine() {
      const content = line.trim();
      line = '';
      if (starts.has(normalize(content))) { countText = !extraTitle(content); found = true; return; }
      if (extraTitle(content)) { countText = false; return; }
      if (countText && index < end && !/^\d+$/.test(content)) words += wordCount(content);
    }
    for (const item of items) {
      line += item.str || '';
      if (item.hasEOL) countLine();
    }
    countLine();
    if (index === first && !found) countText = true;
  }
  return {chapters:String(story.length),...(words ? {words:String(words)} : {})};
}
async function loadPDFChapters(session) {
  const current = () => active === session;
  const chapters = await scanPDFChapters(session.pdf,current);
  if (!current() || !chapters.length) return;
  session.pdfChapters = chapters;
  $('pdfChapters').replaceChildren(new Option('Choose a chapter',''),...chapters.map((chapter,index) => new Option(chapter.title,index)));
  $('chapterTools').hidden = false;
  updatePosition();
  if (!session.work.statsVersion) {
    const metadata = await pdfStatistics(session.pdf,chapters,current);
    if (current()) await storeStats(session.work,metadata);
  }
}

function pdfPageHeadings(items, tree) {
  const lines = [];
  const marked = new Map();
  const stack = [];
  let line = '';
  let size = 0;
  let y;
  function finishLine() {
    if (line.trim()) lines.push({title:line.trim(),size});
    line = '';
    size = 0;
  }
  for (const item of items) {
    if (!('str' in item)) {
      if (item.type === 'endMarkedContent') stack.pop();
      else stack.push(item.id);
      continue;
    }
    const baseline = item.transform[5];
    const height = Math.abs(item.height) || Math.hypot(item.transform[2],item.transform[3]);
    if (line.trim() && item.str.trim() && Math.abs(baseline-y) > Math.max(2,size*.4)) finishLine();
    if (item.str.trim()) {
      y = baseline;
      size = Math.max(size,height);
    }
    line += item.str;
    for (const id of stack) if (id) marked.set(id,(marked.get(id) || '') + item.str + (item.hasEOL ? ' ' : ''));
    if (item.hasEOL) finishLine();
  }
  finishLine();
  const headings = [];
  function collect(node) {
    if (node.role === 'H1') {
      function textOf(child) {
        return child.id ? marked.get(child.id) || '' : (child.children || []).map(textOf).join(' ');
      }
      const title = textOf(node).replace(/\s+/g,' ').trim();
      if (title) headings.push(title);
    } else for (const child of node.children || []) collect(child);
  }
  if (tree) collect(tree);
  const sizes = lines.filter(row => row.size > 0).map(row => row.size).sort((a,b) => a-b);
  const bodySize = sizes[Math.floor((sizes.length-1)/2)];
  const candidates = [];
  for (const row of lines) {
    const explicit = row.title.match(/^(?:chapter|cap[ií]tulo)\s+(\d+|[ivxlcdm]+)(?:\s*[:.\-–—]\s*.{1,120})?$/i);
    const numbered = row.title.match(/^(\d{1,4})\s*[:.\-–—]\s*\p{L}.{1,119}$/u);
    const enlarged = numbered && row.size >= bodySize * 1.12 && !/\.{3,}\s*\d+$/.test(row.title);
    if (explicit || enlarged) candidates.push({number:(explicit || numbered)[1].toLowerCase(),title:row.title});
  }
  return {headings,candidates};
}

const textBlockSelector = 'p,h1,h2,h3,h4,h5,h6,li,td,pre,figcaption,div,section,article,blockquote';
function indexText(page) {
  const entries = [];
  const walker = document.createTreeWalker(page,NodeFilter.SHOW_TEXT);
  let text = '';
  let previousBlock;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.length) continue;
    const block = node.parentElement.closest(textBlockSelector);
    if (entries.length && block !== previousBlock) text += '\n';
    entries.push({node,start:text.length});
    text += node.textContent;
    previousBlock = block;
  }
  const words = Array.from(text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’\-]*/gu),match => match.index);
  return {entries,words,range:document.createRange()};
}

function wordLocation(session,index) {
  const {entries,words} = session.textIndex;
  const offset = words[index];
  if (offset === undefined) return null;
  let low = 0;
  let high = entries.length-1;
  while (low < high) {
    const middle = Math.ceil((low+high)/2);
    if (entries[middle].start <= offset) low = middle;
    else high = middle-1;
  }
  const {node,start} = entries[low];
  return {node,offset:offset-start};
}

function wordBox(session,index) {
  const point = wordLocation(session,index);
  if (!point) return null;
  const {node,offset} = point;
  const {range} = session.textIndex;
  range.setStart(node,offset);
  range.setEnd(node,offset+1);
  return range.getBoundingClientRect();
}

function firstVisibleWord(session) {
  const length = session.textIndex?.words.length || 0;
  if (!length) return;
  const bounds = reading.getBoundingClientRect();
  const horizontal = isPaged();
  let low = 0;
  let high = length-1;
  while (low < high) {
    const middle = Math.floor((low+high)/2);
    const box = wordBox(session,middle);
    const before = horizontal ? box.right <= bounds.left+1 : box.bottom <= bounds.top+1;
    if (before) low = middle+1;
    else high = middle;
  }
  return low;
}

function captureTextAnchor(session) {
  session.textAnchor = firstVisibleWord(session);
  session.textComplete = isPaged()
    ? session.leaf === session.leaves-1
    : reading.scrollTop+reading.clientHeight >= reading.scrollHeight-2;
}

function leafForBox(session,box) {
  const width = Math.max(1,reading.clientWidth);
  return clamp(session.leaf+Math.floor((box.left-reading.getBoundingClientRect().left)/width),0,session.leaves-1);
}

function restoreTextAnchor(session,anchor,complete) {
  if (!Number.isInteger(anchor) || anchor < 0 || anchor >= session.textIndex.words.length) return false;
  const box = wordBox(session,anchor);
  if (isPaged()) turnLeaf(leafForBox(session,box),false);
  else {
    const bounds = reading.getBoundingClientRect();
    if (anchor !== 0 || box.top < bounds.top || box.bottom > bounds.bottom) reading.scrollTop += box.top-bounds.top-2;
  }
  session.textAnchor = anchor;
  session.textComplete = Boolean(complete);
  return true;
}

function paint(offset = 0,anchor,complete) {
  const session = active;
  session.observer?.disconnect();
  reading.className = session.pdf ? 'pdf' : isPaged() ? 'paged' : '';
  reading.replaceChildren();
  if (session.pdf) {
    const width = Math.max(120,reading.clientWidth - 28) * (session.work.scale || 1);
    const slots = Array.from({length:isPaged() ? 1 : count()},(_,i) => {
      const slot = make('div',null,'pdf-slot');
      slot.style.minHeight = Math.round(width * session.ratio + 24) + 'px';
      slot.dataset.index = isPaged() ? session.index : i;
      return slot;
    });
    reading.append(...slots);
    session.observer = new IntersectionObserver(entries => {
      for (const {isIntersecting,target} of entries) {
        if (!isIntersecting) {
          target.renderTask?.cancel();
          target.renderTask = null;
          target.replaceChildren();
          continue;
        }
        if (target.firstChild) continue;
        renderPDF(session,target,width).catch(error => {
          if (error.name !== 'RenderingCancelledException' && target.isConnected) target.replaceChildren(make('p','Page unavailable.'));
        });
      }
    },{root:reading,rootMargin:'250px'});
    slots.forEach(slot => session.observer.observe(slot));
    if (!isPaged()) reading.scrollTop = slots[session.index].offsetTop - reading.offsetTop;
    else reading.scrollTop = 0;
  } else {
    const page = make('article',null,'text-page');
    page.style.setProperty('--size', (session.work.scale || 20) + 'px');
    page.dataset.font = readerFont;
    page.append(session.chapters[session.index].body.cloneNode(true));
    const chapterTitle = session.chapters[session.index].title;
    const heading = [...page.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(node => node.textContent.trim() === chapterTitle &&
      (node.hasAttribute('data-chapter-title') || !node.closest('[data-non-story]')));
    heading?.classList.add('chapter-heading');
    if (readerEmphasis) emphasizeWords(page);
    reading.append(page);
    session.textIndex = indexText(page);
    session.textAnchor = undefined;
    session.textComplete = false;
    if (isPaged()) {
      const width = reading.clientWidth;
      page.style.setProperty('--page-margin', Math.max(18,Math.min(48,width*.06),(width-680)/2) + 'px');
      session.leaves = Math.max(1,Math.ceil(page.scrollWidth / Math.max(1,width)));
      turnLeaf(Math.round(clamp(offset,0,1) * (session.leaves-1)),false);
      for (const image of page.images || page.querySelectorAll('img')) {
        image.addEventListener('load', () => {
          if (active !== session || reading.firstChild !== page || !isPaged()) return;
          const position = fraction();
          session.leaves = Math.max(1,Math.ceil(page.scrollWidth / Math.max(1,width)));
          if (!restoreTextAnchor(session,session.textAnchor,session.textComplete)) turnLeaf(Math.round(position * (session.leaves-1)),false);
          updatePosition();
        }, {once:true});
      }
    } else reading.scrollTop = offset * (reading.scrollHeight - reading.clientHeight);
    if (!restoreTextAnchor(session,anchor,complete)) captureTextAnchor(session);
    session.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
}

function turnLeaf(index,track = true) {
  active.leaf = clamp(index,0,active.leaves-1);
  reading.firstElementChild.style.setProperty('--page-offset', (-active.leaf * reading.clientWidth) + 'px');
  reading.scrollLeft = 0;
  if (track) {
    captureTextAnchor(active);
    updatePosition();
  }
}

async function renderPDF(session,slot,width) {
  const sheet = make('div',null,'pdf-sheet');
  const canvas = make('canvas',null,'pdf-page');
  canvas.setAttribute('aria-label', `Page ${Number(slot.dataset.index)+1}`);
  sheet.append(canvas);
  slot.append(sheet);
  const page = await session.pdf.getPage(Number(slot.dataset.index)+1);
  if (!canvas.isConnected || active !== session) return;
  const scale = width / page.getViewport({scale:1}).width;
  const viewport = page.getViewport({scale});
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(viewport.width*density);
  canvas.height = Math.ceil(viewport.height*density);
  canvas.style.width = viewport.width + 'px';
  canvas.style.height = viewport.height + 'px';
  slot.style.minHeight = Math.ceil(viewport.height+24) + 'px';
  slot.renderTask = page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[density,0,0,density,0,0]});
  await slot.renderTask.promise;
  const annotations = await page.getAnnotations().catch(() => []);
  if (!sheet.isConnected || active !== session) return;
  for (const item of annotations) {
    if (item.subtype !== 'Link' || !item.dest || !item.rect) continue;
    const [x1,y1,x2,y2] = viewport.convertToViewportRectangle(item.rect);
    const button = make('button',null,'pdf-reference');
    button.setAttribute('aria-label','Open internal reference');
    button.title = 'Open internal reference';
    Object.assign(button.style,{left:Math.min(x1,x2)+'px',top:Math.min(y1,y2)+'px',width:Math.abs(x1-x2)+'px',height:Math.abs(y1-y2)+'px'});
    button.onclick = () => openPDFReference(session,item.dest);
    sheet.append(button);
  }
}

function showReference(title, content, jump) {
  $('referenceTitle').textContent = title;
  $('referenceBody').replaceChildren(content);
  $('referenceActions').hidden = !jump;
  $('referenceGo').onclick = jump ? () => { $('reference').close(); jump(); } : null;
  if (!$('reference').open) $('reference').showModal();
}
const reference = $('reference');
function onReferenceBackdrop(event) {
  if (event.target !== reference) return false;
  const {left,right,top,bottom} = reference.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}
let referencePointerOutside = false;
reference.addEventListener('pointerdown',event => { referencePointerOutside = onReferenceBackdrop(event); });
reference.addEventListener('click',event => {
  if (referencePointerOutside && onReferenceBackdrop(event)) reference.close();
  referencePointerOutside = false;
});

reading.addEventListener('click',event => {
  const link = event.target.closest('a[data-note],a[data-end-note-link]');
  if (!link) return;
  event.preventDefault();
  const endNote = link.dataset.endNoteLink;
  let note;
  if (endNote && /^endnotes\d*$/.test(endNote)) {
    const selector = '[data-end-note="' + endNote + '"]';
    note = active?.chapters?.[active.index]?.body.querySelector(selector)
      || active?.chapters?.map(chapter => chapter.body.querySelector(selector)).find(Boolean);
  } else note = active?.notes?.get(link.dataset.note);
  showReference(endNote ? 'End notes' : 'Reference',note?.cloneNode(true) || make('p','This reference could not be found in the document.'));
});

async function openPDFReference(session, destination) {
  try {
    const dest = typeof destination === 'string' ? await session.pdf.getDestination(destination) : destination;
    if (!dest) throw Error();
    const index = Number.isInteger(dest[0]) ? dest[0] : await session.pdf.getPageIndex(dest[0]);
    const page = await session.pdf.getPage(index+1);
    const {items} = await page.getTextContent();
    if (active !== session) return;
    const top = dest[1]?.name === 'XYZ' ? dest[3] : dest[1]?.name?.startsWith('FitH') || dest[1]?.name === 'FitBH' ? dest[2] : null;
    const lines = [];
    for (const item of items) {
      if (!item.str?.trim()) continue;
      const y = item.transform[5];
      const last = lines.at(-1);
      if (last && Math.abs(last.y-y) < 2) last.text += item.str;
      else lines.push({y,text:item.str});
    }
    let start = 0;
    if (Number.isFinite(top) && lines.length) {
      const found = lines.findIndex(line => line.y <= top + 2);
      if (found >= 0) start = found;
    }
    const excerpt = lines.slice(start,start+6).map(line => line.text.trim()).join(' ').slice(0,650);
    showReference(`Reference · page ${index+1}`,make('p',excerpt || 'There is no selectable text at this destination.'),() => go(index));
  } catch {
    if (active === session) showReference('Reference',make('p','Could not open this destination.'));
  }
}

function updatePosition() {
  const session = active;
  if (!session || session.loading) return;
  const {index,pdf,work} = session;
  $('jump').value = index;
  showSelected('jump','jumpLabel');
  if (session.pdfChapters) {
    const current = session.pdfChapters.findLastIndex(chapter => chapter.page <= index);
    $('pdfChapters').value = current < 0 ? '' : current;
    showSelected('pdfChapters','pdfChapterLabel');
  }
  const room = !pdf && isPaged();
  const chapter = session.chapters?.[index];
  const label = chapter?.number ? `Chapter ${chapter.number} / ${session.chapterCount}` : chapter?.title || '';
  $('position').textContent = pdf ? `Page ${index+1} / ${count()}` : `${label}${room ? ` · p. ${session.leaf+1} / ${session.leaves}` : ''}`;
  $('prev').disabled = index === 0 && (!room || session.leaf === 0);
  $('next').disabled = index === count()-1 && (!room || session.leaf >= session.leaves-1);
  work.index = index;
  work.chapterTitle = chapter?.title;
  work.fraction = fraction();
  work.textAnchor = session.textAnchor;
  work.textComplete = session.textComplete;
  const visible = Number.isInteger(session.textAnchor)
    ? session.textComplete ? 1 : session.textAnchor/Math.max(1,session.textIndex.words.length)
    : room ? (session.leaf+1)/session.leaves : (reading.scrollTop+reading.clientHeight)/Math.max(1,reading.scrollHeight);
  const progress = pdf ? (index+1)/count() : session.totalWords
    ? (chapter.startWords + chapter.words*clamp(visible,0,1))/session.totalWords
    : (index+clamp(visible,0,1))/count();
  work.progress = 100 * clamp(progress,0,1);
  setProgress($('readerProgress'),work.progress);
  const marked = onMarker(session);
  $('mark').setAttribute('aria-pressed',marked);
  $('mark').title = marked ? 'Remove bookmark from this page' : 'Bookmark position';
}
function showSelected(select,label) {
  const text = $(select).selectedOptions[0]?.textContent || '';
  $(label).textContent = text;
  $(select).title = text;
}
function persist() {
  if (!active || active.loading) return;
  const work = {...active.work};
  save(work,['opened','index','chapterTitle','fraction','textAnchor','textComplete','progress','mode','scale','marker']).catch(() => notify('Could not save reading progress.'));
}
reading.onscroll = () => {
  if (!active || active.loading) return;
  if (active.pdf && !isPaged()) {
    const slots = reading.children;
    const target = reading.scrollTop + Math.min(reading.clientHeight / 3,120);
    let low = 0;
    let high = slots.length-1;
    while (low < high) {
      const mid = Math.ceil((low+high)/2);
      if (slots[mid].offsetTop-reading.offsetTop <= target) low = mid;
      else high = mid-1;
    }
    active.index = low;
  }
  if (!active.pdf && !isPaged() && Math.abs(reading.scrollTop-active.layoutScrollTop) > 1) {
    captureTextAnchor(active);
    active.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist,200);
};
function go(index,offset = 0,anchor,complete) {
  if (!active || active.loading) return;
  active.index = clamp(index,0,count()-1);
  if (active.pdf && !isPaged()) {
    reading.scrollTop = reading.children[active.index].offsetTop-reading.offsetTop;
    updatePosition();
  } else paint(offset,anchor,complete);
  persist();
}
function step(direction) {
  if (!active || active.loading) return;
  if (!active.pdf && isPaged()) {
    const next = active.leaf+direction;
    if (next >= 0 && next < active.leaves) {
      turnLeaf(next);
      persist();
      return;
    }
  }
  if (active.index+direction < 0 || active.index+direction >= count()) return;
  go(active.index+direction,direction < 0 && isPaged() ? 1 : 0);
}
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('jump').onchange = () => go(Number($('jump').value));
$('pdfChapters').onchange = () => {
  const chapter = $('pdfChapters').value === '' ? null : active?.pdfChapters?.[Number($('pdfChapters').value)];
  if (chapter) go(chapter.page);
};
let touchStart;
reading.addEventListener('touchstart',event => {
  touchStart = event.touches.length === 1 ? event.touches[0] : null;
},{passive:true});
reading.addEventListener('touchend',event => {
  const start = touchStart;
  touchStart = null;
  if (!isPaged() || !start || (active.pdf && reading.scrollWidth > reading.clientWidth+2)) return;
  const end = event.changedTouches[0];
  const x = end.clientX-start.clientX;
  if (Math.abs(x) > 48 && Math.abs(x) > 1.5*Math.abs(end.clientY-start.clientY)) step(x < 0 ? 1 : -1);
},{passive:true});
reading.onkeydown = event => {
  if (!isPaged() || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  step(event.key === 'ArrowLeft' ? -1 : 1);
};
function updateMode() {
  for (const mode of ['vertical','horizontal']) $(mode).setAttribute('aria-pressed',active?.work.mode === mode);
}
function changeMode(mode) {
  if (!active || active.loading) return;
  if (active.work.mode === mode) return;
  const offset = fraction();
  active.work.mode = mode;
  updateMode();
  paint(offset,active.work.textAnchor,active.work.textComplete);
  persist();
}
for (const [id,delta] of [['smaller',-1],['larger',1]]) $(id).onclick = () => {
  if (!active || active.loading) return;
  const offset = fraction();
  const work = active.work;
  work.scale = active.pdf ? clamp((work.scale || 1)+delta*.15,.4,2.5) : clamp((work.scale || 20)+delta*2,12,36);
  paint(offset,work.textAnchor,work.textComplete);
  persist();
};
function markerIndex(session,marker) {
  if (session.chapters?.[marker.index]?.title === marker.chapterTitle) return marker.index;
  const index = marker.chapterTitle ? session.chapters?.findIndex(chapter => chapter.title === marker.chapterTitle) : -1;
  return index >= 0 ? index : marker.index;
}
function onMarker(session) {
  const marker = session.work.marker;
  if (!marker || session.index !== markerIndex(session,marker)) return false;
  if (session.pdf) return true;
  const box = wordBox(session,marker.textAnchor);
  if (box) {
    if (isPaged()) return session.leaf === leafForBox(session,box);
    const bounds = reading.getBoundingClientRect();
    return box.bottom > bounds.top && box.top < bounds.bottom;
  }
  if (isPaged()) return session.leaf === Math.round(marker.fraction*(session.leaves-1));
  const span = Math.max(0,reading.scrollHeight-reading.clientHeight);
  return Math.floor(reading.scrollTop/Math.max(1,reading.clientHeight)) ===
    Math.floor(marker.fraction*span/Math.max(1,reading.clientHeight));
}
$('mark').onclick = () => {
  if (!active || active.loading) return;
  active.work.marker = onMarker(active) ? undefined : {
    index:active.index,fraction:fraction(),chapterTitle:active.chapters?.[active.index]?.title,
    textAnchor:active.textAnchor,textComplete:active.textComplete
  };
  $('goMark').hidden = !active.work.marker;
  updatePosition();
  persist();
};
$('goMark').onclick = () => {
  const marker = active?.work.marker;
  if (marker) go(markerIndex(active,marker),marker.fraction,marker.textAnchor,marker.textComplete);
};
const findDialog = $('findText');
let findRun = 0;
let findSession;
function openFind() {
  if (!active || active.loading || findDialog.open || $('reference').open) return;
  if (findSession !== active) {
    findSession = active;
    $('findQuery').value = '';
    $('findStatus').textContent = '';
    $('findResults').replaceChildren();
  }
  findDialog.showModal();
  $('findQuery').select();
}
$('readerSearch').onclick = openFind;
window.addEventListener('keydown',event => {
  if (!active || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f') return;
  event.preventDefault();
  if (findDialog.open) $('findQuery').select();
  else openFind();
});
findDialog.addEventListener('close',() => { findRun++; });
const searchBlocks = root => [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,pre,figcaption,div,section,article,blockquote')].filter(block =>
  !block.querySelector('h1,h2,h3,h4,h5,h6,p,li,td,pre,figcaption,div,section,article,blockquote'));
function jumpToMatch(index,blockIndex,offset) {
  go(index);
  if (active.pdf) return;
  const article = reading.firstElementChild;
  const block = searchBlocks(article)[blockIndex] || article;
  const walker = document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && offset >= node.length) { offset -= node.length; node = walker.nextNode(); }
  let box = block.getBoundingClientRect();
  if (node) {
    const range = document.createRange();
    range.setStart(node,offset);
    range.setEnd(node,offset+1);
    box = range.getBoundingClientRect();
  }
  const bounds = reading.getBoundingClientRect();
  if (isPaged()) {
    const relative = box.left-bounds.left;
    turnLeaf(Math.floor(Math.max(0,relative)/Math.max(1,reading.clientWidth)));
  } else {
    reading.scrollTop += box.top-bounds.top-18;
    captureTextAnchor(active);
    active.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
  persist();
}
$('findForm').onsubmit = async event => {
  event.preventDefault();
  const session = active;
  const query = $('findQuery').value.trim();
  if (!session || !query) return;
  const run = ++findRun;
  const output = $('findResults');
  const status = $('findStatus');
  output.replaceChildren();
  status.textContent = 'Searching…';
  const needle = normalize(query);
  if (!needle) { status.textContent = 'Enter a word or phrase.'; return; }
  const current = () => run === findRun && active === session && findDialog.open;
  const limit = 60;
  function add(text,index,block,label) {
    const normalized = normalize(text);
    let start = 0;
    while (output.children.length < limit) {
      const at = normalized.indexOf(needle,start);
      if (at < 0) break;
      const result = make('li');
      const excerpt = make('p');
      const before = Math.max(0,at-56);
      const after = Math.min(text.length,at+query.length+80);
      excerpt.append((before ? '…' : '')+text.slice(before,at),make('mark',text.slice(at,at+query.length)),text.slice(at+query.length,after)+(after < text.length ? '…' : ''));
      const jump = make('button','Go to passage');
      jump.onclick = () => { findDialog.close(); jumpToMatch(index,block,at); };
      result.append(make('strong',label),excerpt,jump);
      output.append(result);
      start = at+needle.length;
    }
  }
  try {
    for (let index = 0; index < count() && current() && output.children.length < limit; index++) {
      if (session.pdf) {
        const page = await session.pdf.getPage(index+1);
        const {items} = await page.getTextContent();
        if (!current()) return;
        add(items.map(item => (item.str || '')+(item.hasEOL ? ' ' : '')).join(''),index,-1,`Page ${index+1}`);
      } else {
        const chapter = session.chapters[index];
        const blocks = searchBlocks(chapter.body);
        (blocks.length ? blocks : [chapter.body]).forEach((block,i) => add(block.textContent,index,i,chapter.title));
        if (index % 12 === 11) await new Promise(resolve => setTimeout(resolve,0));
      }
    }
    if (!current()) return;
    const total = output.children.length;
    status.textContent = total === limit ? 'Showing the first 60 results.' : total ? `${total} result(s).` : 'No matches in searchable text.';
  } catch {
    if (current()) status.textContent = 'Could not finish searching.';
  }
};
function closeReader() {
  if (!active) return;
  if ($('reference').open) $('reference').close();
  if (findDialog.open) findDialog.close();
  clearTimeout(persistTimer);
  persist();
  active.observer?.disconnect();
  active.pdfTask?.destroy().catch(() => {});
  active.urls.forEach(url => URL.revokeObjectURL(url));
  active = null;
  reading.replaceChildren();
  $('reader').hidden = true;
  $('library').hidden = false;
  document.body.classList.remove('reading');
  render();
}
$('back').onclick = closeReader;
window.addEventListener('pagehide',persist);
window.addEventListener('resize',() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!active || active.loading) return;
    const {fraction,textAnchor,textComplete} = active.work;
    paint(fraction || 0,textAnchor,textComplete);
    persist();
  },150);
});

try {
  works = await loadLibrary();
} catch { notify('Library storage is unavailable.'); }
pickArea(area);
async function recoverCharacters() {
  for (const work of works.filter(item => item.area === 'fics' && !item.characterMetadata && ['html','epub'].includes(item.format))) {
    try {
      const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
      if (!file) continue;
      const {metadata} = await readText(file,work.format,'fics',false);
      const update = {id:work.id,characters:metadata.characters || work.characters,characterMetadata:true};
      await save(update,['characters','characterMetadata']);
      const current = works.find(item => item.id === work.id);
      if (!current) continue;
      Object.assign(current,update);
      if (editing?.id === work.id && $('details').open) {
        const field = $('fields').querySelector('[data-field=characters]');
        if (field && current.characters) {
          const chips = make('ul',null,'chips metadata-chips');
          chips.append(...values(current,'characters').map(name => make('li',name,'chip')));
          field.replaceWith(chips);
        }
      }
    } catch {}
  }
  if (area === 'fics') {
    render();
    if (!$('filters').hidden) renderFilters();
  }
}
recoverCharacters();
